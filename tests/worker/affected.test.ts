/** FR-012 (CU-15, CU-07): operaciones de la DBU que dejan citas en "Reprogramación requerida". */
import type { ApiErrorBody } from "@shared/errors";
import { addLimaDays, utcToLimaParts } from "@shared/datetime";
import { env } from "cloudflare:workers";
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb, type Db } from "../../src/worker/db/client";
import { AppError } from "../../src/worker/errors";
import { runWithAffected } from "../../src/worker/services/affected";
import { apiFetch, json } from "./helpers";
import {
	book,
	createAdmin,
	createDoctor,
	createStudent,
	DAY,
	insertAppointment,
	insertBlock,
	row,
	type TestDoctor,
} from "./schedule-helpers";

let admin: Awaited<ReturnType<typeof createAdmin>>;
let offset = 3;
// A las 10:00 de Lima: con la hora actual, "30 minutos después" podía caer al día siguiente.
const nextStart = () => (Math.floor(Date.now() / DAY) + (offset += 1)) * DAY + 15 * 60 * 60_000;

beforeAll(async () => {
	admin = await createAdmin();
});

const post = (path: string, body: unknown, method = "POST") => apiFetch(path, { method, cookie: admin.cookie, body });
const stored = (id: string) => row("SELECT status, dbu_reason AS reason, version FROM cita WHERE id = ?", id);
const intact = { status: "scheduled", reason: null, version: 1 };
const moved = (reason: string) => ({ status: "reschedule_required", reason, version: 2 });
const affectedIds = async (response: Response) => {
	expect(response.status).toBe(409);
	const { error } = await json<ApiErrorBody>(response);
	expect(error.code).toBe("APPOINTMENTS_AFFECTED");
	return error.affected!.map((item) => item.id);
};

async function appointmentFor(doctor: TestDoctor, blockId?: string) {
	const student = await createStudent();
	const block = blockId ?? (await insertBlock(doctor, nextStart()));
	return { student, blockId: block, id: await insertAppointment(student.id, block) };
}

/** Programación creada por la API, con una cita en uno de sus bloques. */
async function scheduled() {
	const doctor = await createDoctor();
	const today = utcToLimaParts(Date.now()).date;
	const input = {
		doctorId: doctor.id,
		roomId: doctor.roomId,
		weekdays: [1, 2, 3, 4, 5],
		shift: "morning",
		startTime: "08:00",
		endTime: "10:00",
		validFrom: today,
		validTo: addLimaDays(today, 30),
	};
	const { schedule } = await json<{ schedule: { id: string } }>(await post("/admin/schedules", input));
	const block = await row<{ id: string }>(
		"SELECT id FROM bloque_horario WHERE horario_id = ? AND starts_at > ? ORDER BY starts_at LIMIT 1",
		schedule.id,
		Date.now() + 2 * DAY,
	);
	return { doctor, input, scheduleId: schedule.id, ...(await appointmentFor(doctor, block!.id)) };
}

describe("cierres con citas", () => {
	it("sin confirmar no cambia nada; al confirmar se aplica todo junto", async () => {
		const doctor = await createDoctor();
		const first = await appointmentFor(doctor);
		const startsAt = (await row<{ startsAt: number }>("SELECT starts_at AS startsAt FROM cita WHERE id = ?", first.id))!.startsAt;
		const body = { doctorId: doctor.id, date: utcToLimaParts(startsAt).date, reason: "Ausencia del profesional" };

		expect(await affectedIds(await post("/admin/closures", body))).toEqual([first.id]);
		expect(await stored(first.id)).toEqual(intact);
		expect(await row("SELECT status FROM bloque_horario WHERE id = ?", first.blockId)).toEqual({ status: "open" });
		expect(await row("SELECT COUNT(*) AS total FROM cierre_horario WHERE medico_id = ?", doctor.id)).toEqual({ total: 0 });

		const response = await post("/admin/closures", { ...body, confirmedAppointmentIds: [first.id] });
		expect(response.status).toBe(201);
		// Sin motivo propio para las citas, se usa el del cierre.
		expect(await stored(first.id)).toEqual(moved("Ausencia del profesional"));
		expect(await row("SELECT type FROM historial_cambio_cita WHERE cita_id = ?", first.id)).toEqual({ type: "reschedule_required" });
		expect(await row("SELECT status FROM bloque_horario WHERE id = ?", first.blockId)).toEqual({ status: "closed" });
	});

	it("una cita que el administrador no vio aborta todo y devuelve la lista actualizada", async () => {
		const doctor = await createDoctor();
		const first = await appointmentFor(doctor);
		const startsAt = (await row<{ startsAt: number }>("SELECT starts_at AS startsAt FROM cita WHERE id = ?", first.id))!.startsAt;
		const second = await appointmentFor(doctor, await insertBlock(doctor, startsAt + 30 * 60_000));
		const date = utcToLimaParts(startsAt).date;
		const response = await post("/admin/closures", {
			doctorId: doctor.id,
			date,
			reason: "Ausencia del profesional",
			confirmedAppointmentIds: [first.id],
		});
		expect((await affectedIds(response)).sort()).toEqual([first.id, second.id].sort());
		expect(await stored(first.id)).toEqual(intact);
	});

	it("la guarda del batch cubre una reserva que llega después de la comprobación", async () => {
		const doctor = await createDoctor();
		const blockId = await insertBlock(doctor, nextStart());
		const student = await createStudent();
		const base = getDb(env);
		let lateId = "";
		const racing = Object.assign(Object.create(base) as Db, {
			$client: {
				prepare: (query: string) => env.DB.prepare(query),
				batch: async (statements: D1PreparedStatement[]) => {
					lateId = await insertAppointment(student.id, blockId);
					return env.DB.batch(statements);
				},
			},
		});
		const run = runWithAffected(racing, {
			condition: sql`c.bloque_id = ${blockId}`,
			reason: "Motivo",
			actorId: admin.id,
			now: Date.now(),
			statements: [sql`UPDATE bloque_horario SET status = 'closed' WHERE id = ${blockId}`],
		});
		await expect(run).rejects.toMatchObject({ code: "APPOINTMENTS_AFFECTED" });
		expect(await stored(lateId)).toEqual(intact);
		expect(await row("SELECT status FROM bloque_horario WHERE id = ?", blockId)).toEqual({ status: "open" });
		expect(await row("SELECT COUNT(*) AS total FROM guardia_operacion")).toEqual({ total: 0 });
	});

	it("si cambió la versión del registro, la guarda lo informa sin marcar citas", async () => {
		const doctor = await createDoctor();
		const { id, blockId } = await appointmentFor(doctor);
		const run = runWithAffected(getDb(env), {
			condition: sql`c.bloque_id = ${blockId}`,
			confirmedAppointmentIds: [id],
			reason: "Motivo",
			actorId: admin.id,
			now: Date.now(),
			unchanged: sql`1 = 0`,
			onChanged: () => new AppError("VERSION_CONFLICT"),
			statements: [],
		});
		await expect(run).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
		expect(await stored(id)).toEqual(intact);
	});
});

describe("programaciones con citas", () => {
	it("cambiar el horario exige confirmar y motivo", async () => {
		const { scheduleId, input, id } = await scheduled();
		const change = { ...input, startTime: "09:00", version: 1 };
		const path = `/admin/schedules/${scheduleId}`;
		expect(await affectedIds(await post(path, change, "PATCH"))).toEqual([id]);
		const noReason = await post(path, { ...change, confirmedAppointmentIds: [id] }, "PATCH");
		expect(noReason.status).toBe(400);
		expect((await json<ApiErrorBody>(noReason)).error.fields?.affectedReason).toBeDefined();
		expect(await stored(id)).toEqual(intact);
		const response = await post(path, { ...change, confirmedAppointmentIds: [id], affectedReason: "Cambio de horario" }, "PATCH");
		expect(response.status).toBe(200);
		expect(await stored(id)).toEqual(moved("Cambio de horario"));
	});

	it("dar de baja libera el bloque y la cita sigue siendo la activa de su especialidad", async () => {
		const { scheduleId, id, student, doctor } = await scheduled();
		const path = `/admin/schedules/${scheduleId}/deactivate`;
		expect(await affectedIds(await post(path, { version: 1 }))).toEqual([id]);
		const response = await post(path, { version: 1, confirmedAppointmentIds: [id], affectedReason: "Fin de la programación" });
		expect(response.status).toBe(204);
		expect(await stored(id)).toEqual(moved("Fin de la programación"));
		const again = await book(student.cookie, await insertBlock(doctor, nextStart()));
		expect((await json<ApiErrorBody>(again)).error.code).toBe("SPECIALTY_LIMIT");
	});
});

describe("médico suspendido, desactivado o con otra especialidad", () => {
	it.each(["suspended", "inactive"] as const)("pasar a %s exige confirmar; reactivar no restaura", async (status) => {
		const doctor = await createDoctor();
		const { id } = await appointmentFor(doctor);
		const path = `/admin/users/${doctor.id}/status`;
		const body = { status, reason: "Licencia del profesional", version: 1 };
		expect(await affectedIds(await post(path, body))).toEqual([id]);
		expect(await row("SELECT status FROM usuario WHERE id = ?", doctor.id)).toEqual({ status: "active" });

		const stale = await post(path, { ...body, version: 9, confirmedAppointmentIds: [id] });
		expect((await json<ApiErrorBody>(stale)).error.code).toBe("VERSION_CONFLICT");
		expect(await stored(id)).toEqual(intact);

		expect((await post(path, { ...body, confirmedAppointmentIds: [id] })).status).toBe(200);
		expect(await stored(id)).toEqual(moved("Licencia del profesional"));
		expect((await post(path, { status: "active", version: 2 })).status).toBe(200);
		expect(await stored(id)).toEqual(moved("Licencia del profesional"));
	});

	it("cambiar la especialidad da de baja las programaciones y retira los bloques futuros", async () => {
		const { doctor, scheduleId, id } = await scheduled();
		await env.DB.prepare("INSERT OR IGNORE INTO especialidad (id, name, description, schedule_info, bookable, weekdays, opens_minute, closes_minute) VALUES ('esp-otra', 'Otra', 'Prueba', 'Lun', 1, 63, 0, 1440)").run();
		const path = `/admin/users/${doctor.id}`;
		const body = { version: 1, specialtyId: "esp-otra" };
		expect(await affectedIds(await post(path, body, "PATCH"))).toEqual([id]);
		expect(await row("SELECT especialidad_id AS specialty FROM medico WHERE usuario_id = ?", doctor.id)).toEqual({
			specialty: "esp-medicina",
		});
		expect((await post(path, { ...body, confirmedAppointmentIds: [id] }, "PATCH")).status).toBe(200);
		expect(await stored(id)).toEqual(moved("El médico cambió de especialidad."));
		expect(await row("SELECT deactivated_at IS NOT NULL AS off FROM horario_atencion WHERE id = ?", scheduleId)).toEqual({ off: 1 });
		expect(
			await row("SELECT COUNT(*) AS total FROM bloque_horario WHERE medico_id = ? AND retired_at IS NULL AND starts_at > ?", doctor.id, Date.now()),
		).toEqual({ total: 0 });
	});
});
