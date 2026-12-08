import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import {
	DAY,
	createDoctor,
	createRoom,
	createStudent,
	insertAppointment,
	insertBlock,
	insertTemplate,
	seedSpecialty,
	slotAt,
} from "./schedule-helpers";

const DB = env.DB;
const now = Date.now();

function insertUser(overrides: Record<string, unknown> = {}) {
	const row = {
		id: crypto.randomUUID(),
		email: `u${Math.random().toString(36).slice(2, 10)}@unsch.edu.pe`,
		role: "student",
		status: "active",
		first_names: "Ana",
		last_names: "Prueba",
		dni: String(Math.floor(10_000_000 + Math.random() * 89_999_999)),
		search_text: "prueba ana",
		created_at: now,
		updated_at: now,
		...overrides,
	};
	const columns = Object.keys(row);
	return DB.prepare(
		`INSERT INTO usuario (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
	)
		.bind(...Object.values(row))
		.run();
}

describe("restricciones de la base de datos (constitución V)", () => {
	let existing: { email: string; dni: string };

	beforeAll(async () => {
		existing = { email: "existente@unsch.edu.pe", dni: "11112222" };
		await insertUser(existing);
	});

	it("acepta un usuario válido", async () => {
		await expect(insertUser()).resolves.toBeTruthy();
	});

	it("rechaza un correo que no termina en @unsch.edu.pe", async () => {
		await expect(insertUser({ email: "ana@gmail.com" })).rejects.toThrow();
	});

	it("rechaza un DNI de 7 dígitos o con letras", async () => {
		await expect(insertUser({ dni: "1234567" })).rejects.toThrow();
		await expect(insertUser({ dni: "1234567A" })).rejects.toThrow();
	});

	it("rechaza un rol o un estado fuera del catálogo", async () => {
		await expect(insertUser({ role: "pharmacist" })).rejects.toThrow();
		await expect(insertUser({ status: "deleted" })).rejects.toThrow();
	});

	it("rechaza un correo o un DNI duplicados", async () => {
		await expect(insertUser({ email: existing.email })).rejects.toThrow();
		await expect(insertUser({ dni: existing.dni })).rejects.toThrow();
	});

	it("rechaza un perfil con usuario_id inexistente (clave foránea)", async () => {
		await DB.prepare("INSERT OR IGNORE INTO escuela_profesional (id, name, faculty) VALUES (?, ?, ?)")
			.bind("esc-prueba", "Escuela de Prueba", "Facultad de Prueba")
			.run();
		await expect(
			DB.prepare("INSERT INTO estudiante (usuario_id, student_code, escuela_profesional_id) VALUES (?, ?, ?)")
				.bind("no-existe", "20240001", "esc-prueba")
				.run(),
		).rejects.toThrow();
	});

	it("evento_seguridad es de solo lectura: UPDATE y DELETE fallan (FR-034a)", async () => {
		const id = crypto.randomUUID();
		await DB.prepare("INSERT INTO evento_seguridad (id, type, occurred_at) VALUES (?, 'LOGOUT', ?)")
			.bind(id, now)
			.run();
		await expect(
			DB.prepare("UPDATE evento_seguridad SET type = 'LOGIN_SUCCEEDED' WHERE id = ?").bind(id).run(),
		).rejects.toThrow(/solo lectura/);
		await expect(DB.prepare("DELETE FROM evento_seguridad WHERE id = ?").bind(id).run()).rejects.toThrow(
			/solo lectura/,
		);
	});
});

describe("restricciones de agenda y citas (feature 002; RN07, RN08)", () => {
	it("una sola cita activa por bloque: la segunda falla y una cancelada lo libera", async () => {
		const doctor = await createDoctor();
		const block = await insertBlock(doctor, slotAt(3 * DAY));
		const [first, second] = [await createStudent(), await createStudent()];
		const appointment = await insertAppointment(first.id, block);
		await expect(insertAppointment(second.id, block)).rejects.toThrow(/UNIQUE/);
		await DB.prepare(
			"UPDATE cita SET status='cancelled', cancelled_at=?1, cancelled_by=?2, cancel_reason='Motivo', cancel_late=0, cancel_counts=1 WHERE id=?3",
		)
			.bind(now, first.id, appointment)
			.run();
		await expect(insertAppointment(second.id, block)).resolves.toBeTruthy();
	});

	it("cruce de citas: el mismo estudiante no puede tener dos a la misma hora", async () => {
		const odonto = await seedSpecialty("esp-odonto-t", "Odontología de prueba");
		const [a, b] = [await createDoctor(), await createDoctor({ specialtyId: odonto })];
		const student = await createStudent();
		const at = slotAt(4 * DAY);
		await insertAppointment(student.id, await insertBlock(a, at));
		await expect(insertAppointment(student.id, await insertBlock(b, at))).rejects.toThrow(/UNIQUE/);
	});

	it("una sola cita activa por especialidad (RN07)", async () => {
		const doctor = await createDoctor();
		const student = await createStudent();
		const first = await insertAppointment(student.id, await insertBlock(doctor, slotAt(5 * DAY)));
		const other = await insertBlock(doctor, slotAt(6 * DAY));
		await expect(insertAppointment(student.id, other)).rejects.toThrow(/RN07_SPECIALTY/);
		await DB.prepare("UPDATE cita SET status='reschedule_required', dbu_reason='Cierre' WHERE id=?").bind(first).run();
		await expect(insertAppointment(student.id, other)).rejects.toThrow(/RN07_SPECIALTY/);
		await DB.prepare(
			"UPDATE cita SET status='cancelled', cancelled_at=?1, cancelled_by=?2, cancel_reason='Motivo', cancel_late=0, cancel_counts=0 WHERE id=?3",
		)
			.bind(now, student.id, first)
			.run();
		await expect(insertAppointment(student.id, other)).resolves.toBeTruthy();
	});

	it("una cita ya iniciada no cuenta como activa de la especialidad", async () => {
		const doctor = await createDoctor();
		const student = await createStudent();
		await insertAppointment(student.id, await insertBlock(doctor, slotAt(-2 * DAY)));
		await expect(insertAppointment(student.id, await insertBlock(doctor, slotAt(7 * DAY)))).resolves.toBeTruthy();
	});

	it("plantillas solapadas del mismo médico o consultorio abortan; las demás se aceptan", async () => {
		const doctor = await createDoctor();
		const other = await createDoctor();
		await insertTemplate(doctor, { weekdays: 1, startMinute: 480, endMinute: 720, validFrom: "2027-01-01", validTo: "2027-03-01" });
		const overlap = { weekdays: 1, startMinute: 690, endMinute: 780, validFrom: "2027-02-01", validTo: "2027-04-01" };
		await expect(insertTemplate(doctor, { ...overlap, roomId: await createRoom() })).rejects.toThrow(/SCHEDULE_CROSS/);
		await expect(insertTemplate(other, { ...overlap, roomId: doctor.roomId })).rejects.toThrow(/SCHEDULE_CROSS/);
		await expect(insertTemplate(doctor, { ...overlap, weekdays: 2 })).resolves.toBeTruthy();
		await expect(insertTemplate(doctor, { ...overlap, startMinute: 720, endMinute: 780 })).resolves.toBeTruthy();
		await expect(insertTemplate(doctor, { ...overlap, validFrom: "2027-04-01", validTo: "2027-05-01" })).resolves.toBeTruthy();
	});

	it("sin borrado de citas, historial de solo inserción y guardia que rechaza ok = 0", async () => {
		const doctor = await createDoctor();
		const student = await createStudent();
		const appointment = await insertAppointment(student.id, await insertBlock(doctor, slotAt(8 * DAY)));
		await expect(DB.prepare("DELETE FROM cita WHERE id = ?").bind(appointment).run()).rejects.toThrow();
		await DB.prepare("INSERT INTO historial_cambio_cita (id, cita_id, type, occurred_at, actor_id, late) VALUES ('h-1', ?, 'booked', ?, ?, 0)")
			.bind(appointment, now, student.id)
			.run();
		await expect(DB.prepare("UPDATE historial_cambio_cita SET late = 1 WHERE id = 'h-1'").run()).rejects.toThrow();
		await expect(DB.prepare("DELETE FROM historial_cambio_cita WHERE id = 'h-1'").run()).rejects.toThrow();
		await expect(DB.prepare("INSERT INTO guardia_operacion (ok) VALUES (0)").run()).rejects.toThrow(/CHECK/);
	});
});

describe("RN07 con llegada e inasistencia (feature 003, research R6)", () => {
	const set = (id: string, query: string) => env.DB.prepare(`UPDATE cita SET ${query} WHERE id = ?`).bind(id).run();

	async function twoOfSameSpecialty(first: { offset: number; status?: "no_show" | "reschedule_required" }) {
		const doctor = await createDoctor();
		const student = await createStudent();
		const old = await insertAppointment(student.id, await insertBlock(doctor, slotAt(first.offset)), { status: first.status });
		const next = await insertAppointment(student.id, await insertBlock(doctor, slotAt(5 * DAY)), {});
		return { old, next };
	}

	it("permite marcar llegada o deshacer la inasistencia de una cita ya iniciada", async () => {
		const { old } = await twoOfSameSpecialty({ offset: -2 * DAY, status: "no_show" });
		await set(old, `status = 'scheduled', updated_at = ${Date.now()}, arrived_at = 1`);
	});

	it("no bloquea llegada ni cambio de consultorio con otra por reprogramar", async () => {
		const doctor = await createDoctor();
		const student = await createStudent();
		const next = await insertAppointment(student.id, await insertBlock(doctor, slotAt(5 * DAY)), {});
		await insertAppointment(student.id, await insertBlock(doctor, slotAt(-2 * DAY)), { status: "reschedule_required" });
		await set(next, "arrived_at = 1");
		await set(next, `consultorio_id = '${await createRoom()}'`);
	});

	it("sigue impidiendo reprogramar o reactivar una cita futura que choque", async () => {
		const doctor = await createDoctor();
		const student = await createStudent();
		await insertAppointment(student.id, await insertBlock(doctor, slotAt(5 * DAY)), {});
		const cancelled = await insertAppointment(student.id, await insertBlock(doctor, slotAt(6 * DAY)), { status: "cancelled" });
		await expect(set(cancelled, `status = 'scheduled', updated_at = ${Date.now()}`)).rejects.toThrow(/RN07_SPECIALTY/);
		await expect(
			insertAppointment(student.id, await insertBlock(doctor, slotAt(7 * DAY)), {}),
		).rejects.toThrow(/RN07_SPECIALTY/);
	});
});
