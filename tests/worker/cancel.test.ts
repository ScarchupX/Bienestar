/** CU-06 (RF09): cancelación, 24 h en America/Lima (RN02), conteo RN05 y liberación del bloque. */
import type { Appointment } from "@shared/appointments";
import { limaToUtc } from "@shared/datetime";
import type { ApiErrorBody } from "@shared/errors";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { cancelAppointment } from "../../src/worker/services/appointments";
import { apiFetch, json } from "./helpers";
import {
	createDoctor,
	createStudent,
	DAY,
	insertAppointment,
	insertBlock,
	insertPenalty,
	row,
	slotAt,
	type AppointmentOptions,
	type TestDoctor,
} from "./schedule-helpers";

let doctor: TestDoctor;
let offset = 3;
const nextStart = () => slotAt((offset += 1) * DAY);

beforeAll(async () => {
	doctor = await createDoctor();
});

async function setup(startsAt = nextStart(), options: AppointmentOptions = {}) {
	const student = await createStudent();
	const blockId = await insertBlock(doctor, startsAt);
	const id = await insertAppointment(student.id, blockId, options);
	return { student, blockId, id };
}

const cancel = (cookie: string, id: string, extra: Record<string, unknown> = {}) =>
	apiFetch(`/me/appointments/${id}/cancel`, {
		method: "POST",
		cookie,
		body: { reason: "Cruce con un examen", version: 1, acknowledgeLate: false, ...extra },
	});

const errorCode = async (response: Response) => (await json<ApiErrorBody>(response)).error.code;

const blockState = async (blockId: string) =>
	row<{ occupied: number }>(
		"SELECT EXISTS (SELECT 1 FROM cita WHERE bloque_id = ? AND status IN ('scheduled','attended','no_show')) AS occupied",
		blockId,
	);

describe("anticipación de 24 h en America/Lima", () => {
	// 19:00 del 10 en Lima es 00:00 del 11 en UTC: el cálculo no depende del día UTC.
	it.each([
		["exactamente 24 h no es tardía", "2031-03-10", 19 * 60, 0, false],
		["1 ms menos sí es tardía", "2031-03-11", 19 * 60, 1, true],
		["cruzando la medianoche UTC", "2031-03-12", 18 * 60 + 30, 60 * 60_000, true],
		["con más anticipación no es tardía", "2031-03-13", 19 * 60 + 30, -60_000, false],
	])("%s", async (_label, date, minute, lateness, late) => {
		const startsAt = limaToUtc(date, minute);
		const { student, id } = await setup(startsAt);
		const now = startsAt - DAY + lateness;
		const result = await cancelAppointment(getDb(env), {
			studentId: student.id,
			appointmentId: id,
			input: { reason: "Cruce con un examen", version: 1, acknowledgeLate: true },
			now,
		});
		expect(result.cancellation?.late).toBe(late);
	});

	it("una cancelación tardía sin acknowledgeLate responde 400 y no cambia nada", async () => {
		const { student, id } = await setup(slotAt(2 * 60 * 60_000));
		const response = await cancel(student.cookie, id);
		expect(response.status).toBe(400);
		expect(await row("SELECT status FROM cita WHERE id = ?", id)).toEqual({ status: "scheduled" });
		const accepted = await cancel(student.cookie, id, { acknowledgeLate: true });
		expect(accepted.status).toBe(200);
		expect((await json<Appointment>(accepted)).cancellation?.late).toBe(true);
	});
});

describe("cancelación", () => {
	it("cancela, conserva la cita con autor y motivo, registra el historial y libera el bloque", async () => {
		const { student, blockId, id } = await setup();
		const response = await cancel(student.cookie, id);
		expect(response.status).toBe(200);
		expect(await json<Appointment>(response)).toMatchObject({
			status: "cancelled",
			version: 2,
			cancellation: { reason: "Cruce con un examen", late: false },
			actions: { canCancel: false, canReschedule: false, cancellationsThisCycle: 1 },
		});
		expect(await row("SELECT cancelled_by AS author, cancel_counts AS counts FROM cita WHERE id = ?", id)).toEqual({
			author: student.id,
			counts: 1,
		});
		expect(await row("SELECT type, late FROM historial_cambio_cita WHERE cita_id = ?", id)).toEqual({ type: "cancelled", late: 0 });
		expect(await blockState(blockId)).toEqual({ occupied: 0 });
		const other = await createStudent();
		expect((await apiFetch("/me/appointments", { method: "POST", cookie: other.cookie, body: { blockId, acceptRules: true } })).status).toBe(201);
	});

	it("un bloque cerrado sigue cerrado tras cancelar", async () => {
		const { student, blockId, id } = await setup();
		await env.DB.prepare("UPDATE bloque_horario SET status = 'closed' WHERE id = ?").bind(blockId).run();
		expect((await cancel(student.cookie, id)).status).toBe(200);
		expect(await row("SELECT status FROM bloque_horario WHERE id = ?", blockId)).toEqual({ status: "closed" });
	});

	it.each(["", "abcd", "x".repeat(301)])("motivo fuera de 5–300 → 400 (%#)", async (reason) => {
		const { student, id } = await setup();
		expect((await cancel(student.cookie, id, { reason })).status).toBe(400);
	});

	it.each(["attended", "cancelled", "no_show"] as const)("una cita %s no se puede modificar", async (status) => {
		const { student, id } = await setup(nextStart(), { status });
		const response = await cancel(student.cookie, id);
		expect(response.status).toBe(409);
		expect(await errorCode(response)).toBe("APPOINTMENT_NOT_MODIFIABLE");
	});

	it("una cita iniciada no se puede cancelar; versión antigua y cita ajena", async () => {
		const started = await setup(slotAt(-DAY));
		expect(await errorCode(await cancel(started.student.cookie, started.id, { acknowledgeLate: true }))).toBe(
			"APPOINTMENT_NOT_MODIFIABLE",
		);
		const stale = await setup();
		const response = await cancel(stale.student.cookie, stale.id, { version: 9 });
		expect(response.status).toBe(409);
		expect(await errorCode(response)).toBe("APPOINTMENT_CHANGED");
		const other = await createStudent();
		expect((await cancel(other.cookie, stale.id)).status).toBe(404);
		expect(await row("SELECT COUNT(*) AS total FROM historial_cambio_cita WHERE cita_id = ?", stale.id)).toEqual({ total: 0 });
	});

	it("el conteo es del ciclo en curso y nunca bloquea (RN05)", async () => {
		const student = await createStudent();
		const add = async (options: AppointmentOptions) =>
			insertAppointment(student.id, await insertBlock(doctor, nextStart()), options);
		await add({ status: "cancelled", cancelledAt: Date.now() });
		await add({ status: "cancelled", cancelledAt: Date.now() });
		await add({ status: "cancelled", cancelledAt: Date.now() - 400 * DAY });
		await add({ status: "cancelled", cancelledAt: Date.now(), cancelCounts: false });
		const id = await add({});
		const detail = await json<Appointment>(await apiFetch(`/me/appointments/${id}`, { cookie: student.cookie }));
		expect(detail.actions.cancellationsThisCycle).toBe(2);
		const response = await cancel(student.cookie, id);
		expect(response.status).toBe(200);
		expect((await json<Appointment>(response)).actions.cancellationsThisCycle).toBe(3);
	});

	it("desde reprogramación requerida no es tardía ni cuenta, aunque la hora ya haya pasado", async () => {
		const { student, id } = await setup(slotAt(-2 * DAY), { status: "reschedule_required" });
		const response = await cancel(student.cookie, id);
		expect(response.status).toBe(200);
		expect(await json<Appointment>(response)).toMatchObject({ cancellation: { late: false }, actions: { cancellationsThisCycle: 0 } });
		expect(await row("SELECT cancel_counts AS counts FROM cita WHERE id = ?", id)).toEqual({ counts: 0 });
	});

	it("un estudiante suspendido sí puede cancelar", async () => {
		const { student, id } = await setup();
		await insertPenalty(student.id);
		expect((await cancel(student.cookie, id)).status).toBe(200);
	});
});
