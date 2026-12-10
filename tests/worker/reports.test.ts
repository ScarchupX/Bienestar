/** Reportes de citas, inasistencias/sanciones y consumo (contracts/reports.md; FR-022 a FR-025). */
import { APPOINTMENT_STATUS_LABELS } from "@shared/appointments";
import { toCsv } from "@shared/csv";
import { formatDateTime, limaToUtc } from "@shared/datetime";
import type { AbsenceReport, AppointmentReport, ConsumptionReport } from "@shared/reports";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { createSessionDoctor, insertMedication } from "./clinical-helpers";
import { insertAbsence, insertLot, insertPrescription } from "./dbu-helpers";
import { apiFetch, json } from "./helpers";
import { createAdmin, createDoctor, createStudent, insertAppointment, insertBlock, insertPenalty, type TestDoctor } from "./schedule-helpers";

let admin: Awaited<ReturnType<typeof createAdmin>>;
let doctor: TestDoctor;
beforeAll(async () => {
	admin = await createAdmin();
	doctor = await createDoctor();
});

const get = (path: string) => apiFetch(path, { cookie: admin.cookie });
const report = async <T>(path: string) => json<T>(await get(path));

/** Líneas del CSV sin el BOM; comprueba que solo haya uno. */
async function csv(path: string): Promise<string[]> {
	const response = await get(path);
	expect(response.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
	expect(response.headers.get("Content-Disposition")).toMatch(/attachment; filename="[a-z-]+_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv"/);
	const bytes = new Uint8Array(await response.arrayBuffer());
	expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
	const text = new TextDecoder().decode(bytes.slice(3));
	expect(text.codePointAt(0)).not.toBe(0xfeff);
	return text.replace(/\r\n$/, "").split("\r\n");
}

async function cita(date: string, minute: number, status: "scheduled" | "attended" | "cancelled" | "no_show" = "attended") {
	const student = await createStudent();
	const id = await insertAppointment(student.id, await insertBlock(doctor, limaToUtc(date, minute)), {
		status,
		reason: "Motivo clínico ficticio",
	});
	return { id, student };
}

describe("reporte de citas (FR-022, FR-025)", () => {
	const period = "from=2020-03-01&to=2020-03-31";

	beforeAll(async () => {
		await cita("2020-03-01", 0, "attended");
		await cita("2020-03-31", 23 * 60 + 30, "cancelled");
		await cita("2020-02-29", 23 * 60 + 30);
		await cita("2020-04-01", 0);
	});

	it("cuenta por la fecha de la cita en hora de Lima, con totales y detalle sin estudiantes", async () => {
		const result = await report<AppointmentReport>(`/admin/reports/appointments?${period}`);
		expect(result.total).toBe(2);
		expect(result.byStatus).toEqual({ scheduled: 0, attended: 1, cancelled: 1, no_show: 0, reschedule_required: 0 });
		expect(result.bySpecialty.map((entry) => entry.total)).toEqual([2]);
		expect(result.byDoctor).toHaveLength(1);
		expect(Object.keys(result.rows[0]!).sort()).toEqual(["code", "doctor", "specialty", "startsAt", "status"]);
		expect(result.rows.map((row) => row.status)).toEqual(["attended", "cancelled"]);
		expect(JSON.stringify(result)).not.toMatch(/Motivo clínico|studentCode/);
	});

	it("filtra por especialidad, médico y estado, y el CSV lleva las mismas filas", async () => {
		const query = `${period}&status=attended&doctorId=${doctor.id}&specialtyId=${doctor.specialtyId}`;
		expect((await report<AppointmentReport>(`/admin/reports/appointments?${query}`)).total).toBe(1);
		const lines = await csv(`/admin/reports/appointments?${query}&format=csv`);
		expect(lines[0]).toBe("Código de cita,Fecha,Especialidad,Médico,Estado");
		expect(lines).toHaveLength(2);
		expect(lines[1]).toMatch(/,01\/03\/2020 00:00,.*,Atendida$/);
		expect((await report<AppointmentReport>(`/admin/reports/appointments?${period}&doctorId=otro`)).total).toBe(0);
	});

	it("el CSV, armado en SQL, es idéntico al que daría `toCsv`", async () => {
		await env.DB.prepare(`UPDATE usuario SET first_names = '=Mario, "M"', last_names = 'Ficticio' WHERE id = ?`).bind(doctor.id).run();
		const { rows } = await report<AppointmentReport>(`/admin/reports/appointments?${period}`);
		const expected = toCsv([
			["Código de cita", "Fecha", "Especialidad", "Médico", "Estado"],
			...rows.map((row) => [row.code, formatDateTime(row.startsAt), row.specialty, row.doctor, APPOINTMENT_STATUS_LABELS[row.status]]),
		]);
		const bytes = await (await get(`/admin/reports/appointments?${period}&format=csv`)).arrayBuffer();
		expect(new TextDecoder("utf-8").decode(bytes)).toBe(expected.slice(1));
		expect(expected).toContain(`"'=Mario, ""M"" Ficticio"`);
		const empty = await get("/admin/reports/appointments?from=2001-01-01&to=2001-01-31&format=csv");
		expect((await empty.text()).split(/[\r\n]+/)).toEqual(["Código de cita,Fecha,Especialidad,Médico,Estado", ""]);
	});

	it("un periodo vacío responde en cero", async () => {
		const result = await report<AppointmentReport>("/admin/reports/appointments?from=2001-01-01&to=2001-01-31");
		expect(result).toMatchObject({ total: 0, bySpecialty: [], byDoctor: [], rows: [] });
	});

	it("rechaza el rango invertido o de más de un año indicando el campo", async () => {
		for (const query of ["from=2020-03-02&to=2020-03-01", "from=2020-01-01&to=2021-01-01"]) {
			const response = await get(`/admin/reports/appointments?${query}`);
			expect(response.status).toBe(400);
			expect(await json(response)).toMatchObject({ error: { fields: { to: expect.any(String) } } });
		}
		expect((await get("/admin/reports/absences?from=2020-01-01&to=2020-12-31")).status).toBe(200);
		expect((await get("/admin/reports/consumption")).status).toBe(400);
	});
});

describe("reporte de inasistencias y sanciones (FR-023, FR-025)", () => {
	const period = "from=2021-05-01&to=2021-05-31";
	const at = (day: number) => limaToUtc(`2021-05-${String(day).padStart(2, "0")}`, 9 * 60);
	let sanctioned: Awaited<ReturnType<typeof createStudent>>;

	beforeAll(async () => {
		const states = ["pending", "countable", "justified", "forgiven", "undone"] as const;
		for (const [index, state] of states.entries()) {
			const { id } = await cita("2021-05-10", 8 * 60 + index * 30, "no_show");
			await insertAbsence(id, { state });
		}
		// Anterior al control de faltas: en Inasistencia y sin fila en `inasistencia`.
		await cita("2021-05-11", 8 * 60, "no_show");
		sanctioned = await createStudent();
		await env.DB.prepare("UPDATE usuario SET first_names = '=Fórmula', last_names = 'Ficticia' WHERE id = ?").bind(sanctioned.id).run();
		await insertPenalty(sanctioned.id, { status: "completed", startsAt: at(2), endsAt: limaToUtc("2021-06-01") });
		// Activa en la base pero ya vencida: cuenta como Cumplida.
		await insertPenalty(sanctioned.id, { status: "active", startsAt: at(20) });
		await insertPenalty((await createStudent()).id, { status: "revoked", startsAt: at(31) });
		await insertPenalty((await createStudent()).id, { status: "completed", startsAt: limaToUtc("2021-06-01") });
	});

	it("desglosa las faltas y lista una fila por penalidad sin especialidad ni notas", async () => {
		const result = await report<AbsenceReport>(`/admin/reports/absences?${period}`);
		expect(result.absences).toEqual({ total: 5, pending: 1, countable: 1, justified: 2, untracked: 1 });
		expect(result.penaltiesByStatus).toEqual({ active: 0, completed: 2, revoked: 1 });
		expect(result.students).toBe(2);
		expect(result.rows).toHaveLength(3);
		expect(Object.keys(result.rows[0]!).sort()).toEqual(["days", "endsAt", "fullName", "startsAt", "status", "studentCode"]);
		expect(JSON.stringify(result)).not.toMatch(/Medicina|Motivo|inasistencias injustificadas/);
	});

	it("el CSV antepone los totales y neutraliza las fórmulas", async () => {
		const lines = await csv(`/admin/reports/absences?${period}&format=csv`);
		const blank = lines.indexOf("");
		expect(lines.slice(0, blank)).toEqual([
			"Inasistencias,5",
			"Por confirmar,1",
			"Computables,1",
			"Justificadas,2",
			"Sin control,1",
			"Penalidades activas,0",
			"Penalidades cumplidas,2",
			"Penalidades revocadas,1",
			"Estudiantes sancionados,2",
		]);
		expect(lines[blank + 1]).toBe("Código de estudiante,Estudiante,Días,Inicio,Fin,Estado");
		expect(lines.slice(blank + 2)).toHaveLength(3);
		expect(lines[blank + 2]).toBe(`${sanctioned.code},'=Fórmula Ficticia,30,02/05/2021,31/05/2021,Cumplida`);
		expect(lines.join("\n")).not.toMatch(/Medicina|Motivo/);
	});
});

describe("reporte de consumo (FR-023)", () => {
	it("suma lo dispensado y dado de baja por medicamento según la fecha del movimiento", async () => {
		const session = await createSessionDoctor();
		const medication = await insertMedication({ stock: 0 });
		const lot = await insertLot(medication, { quantity: 100 });
		const move = (type: "in" | "writeoff", quantity: number, date: string) =>
			env.DB.prepare(
				`INSERT INTO movimiento_inventario (id, medicamento_id, lote_id, type, quantity, balance, reason, actor_id, created_at)
				 VALUES (?, ?, ?, ?, ?, 0, 'Motivo ficticio', ?, ?)`,
			)
				.bind(crypto.randomUUID(), medication, lot, type, quantity, session.id, limaToUtc(date, 12 * 60))
				.run();
		await move("in", 50, "2022-07-05");
		await move("writeoff", -7, "2022-07-06");
		await move("writeoff", -3, "2022-07-31");
		await move("writeoff", -99, "2022-08-01");
		const prescription = await insertPrescription((await cita("2022-07-04", 8 * 60)).id, [{ medicationId: medication, quantity: 5 }]);
		const dispensationId = crypto.randomUUID();
		await env.DB.batch([
			env.DB.prepare("INSERT INTO dispensacion (id, receta_id, request_id, actor_id, created_at) VALUES (?, ?, ?, ?, ?)").bind(
				dispensationId,
				prescription.id,
				crypto.randomUUID(),
				session.id,
				limaToUtc("2022-07-07"),
			),
			env.DB.prepare(
				`INSERT INTO movimiento_inventario
					(id, medicamento_id, lote_id, type, quantity, balance, dispensacion_id, item_position, actor_id, created_at)
				 VALUES (?, ?, ?, 'dispense', -4, 0, ?, 1, ?, ?)`,
			).bind(crypto.randomUUID(), medication, lot, dispensationId, session.id, limaToUtc("2022-07-07")),
		]);

		const period = "from=2022-07-01&to=2022-07-31";
		const result = await report<ConsumptionReport>(`/admin/reports/consumption?${period}`);
		expect(result.rows).toEqual([expect.objectContaining({ dispensed: 4, writtenOff: 10 })]);
		const lines = await csv(`/admin/reports/consumption?${period}&format=csv`);
		expect(lines[0]).toBe("Código,Medicamento,Presentación,Dispensadas,Dadas de baja");
		expect(lines[1]).toMatch(/,4,10$/);
	});
});

describe("permisos (FR-026)", () => {
	it("solo el administrador genera reportes", async () => {
		const student = await createStudent();
		for (const name of ["appointments", "absences", "consumption"]) {
			const path = `/admin/reports/${name}?from=2020-01-01&to=2020-01-31&format=csv`;
			expect((await apiFetch(path)).status).toBe(401);
			expect((await apiFetch(path, { cookie: student.cookie })).status).toBe(403);
		}
	});
});
