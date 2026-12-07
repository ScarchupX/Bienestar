/** CU-07 (RF10): reprogramación todo o nada (FR-027 a FR-030, FR-012a; RN02, RN03, RN07, RN08). */
import type { Appointment, Availability } from "@shared/appointments";
import { utcToLimaParts } from "@shared/datetime";
import type { ApiErrorBody } from "@shared/errors";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { rescheduleAppointment } from "../../src/worker/services/appointments";
import { apiFetch, json } from "./helpers";
import {
	book,
	createDoctor,
	createStudent,
	DAY,
	insertAppointment,
	insertBlock,
	insertPenalty,
	row,
	seedSpecialty,
	slotAt,
	type AppointmentOptions,
	type TestDoctor,
} from "./schedule-helpers";

let doctor: TestDoctor;
let colleague: TestDoctor;
let dental: TestDoctor;
let offset = 3;
const nextStart = () => slotAt((offset += 1) * DAY);

beforeAll(async () => {
	doctor = await createDoctor();
	colleague = await createDoctor();
	dental = await createDoctor({ specialtyId: await seedSpecialty("esp-odontologia", "Odontología") });
});

async function setup(startsAt = nextStart(), options: AppointmentOptions = {}) {
	const student = await createStudent();
	const blockId = await insertBlock(doctor, startsAt);
	const id = await insertAppointment(student.id, blockId, options);
	return { student, blockId, id };
}

const reschedule = (cookie: string, id: string, blockId: string, extra: Record<string, unknown> = {}) =>
	apiFetch(`/me/appointments/${id}/reschedule`, {
		method: "POST",
		cookie,
		body: { blockId, version: 1, acknowledgeLate: false, ...extra },
	});

const errorOf = async (response: Response) => (await json<ApiErrorBody>(response)).error;
const stored = (id: string) => row("SELECT bloque_id AS blockId, status, version, rescheduled FROM cita WHERE id = ?", id);
const untouched = (blockId: string) => ({ blockId, status: "scheduled", version: 1, rescheduled: 0 });

describe("reprogramación", () => {
	it("conserva el código, marca 'Reprogramada', registra ambos horarios y libera el anterior", async () => {
		const { student, blockId, id } = await setup();
		const before = await row<{ code: string; startsAt: number }>("SELECT code, starts_at AS startsAt FROM cita WHERE id = ?", id);
		const start = nextStart();
		const target = await insertBlock(colleague, start);
		const response = await reschedule(student.cookie, id, target);
		expect(response.status).toBe(200);
		const result = await json<Appointment>(response);
		expect(result).toMatchObject({ code: before!.code, status: "scheduled", rescheduled: true, startsAt: start, version: 2 });
		expect(result.doctor.id).toBe(colleague.id);
		expect(result.history?.at(-1)).toMatchObject({ type: "rescheduled", fromStartsAt: before!.startsAt, toStartsAt: start, late: false });
		const other = await createStudent();
		expect((await book(other.cookie, blockId)).status).toBe(201);
	});

	it("dos reprogramaciones al mismo bloque: gana una y la otra queda intacta (doble reserva simultánea)", async () => {
		const first = await setup();
		const second = await setup();
		const target = await insertBlock(doctor, nextStart());
		const responses = await Promise.all([
			reschedule(first.student.cookie, first.id, target),
			reschedule(second.student.cookie, second.id, target),
		]);
		expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
		const loser = responses[0]!.status === 409 ? first : second;
		expect((await errorOf(responses.find((response) => response.status === 409)!)).code).toBe("SLOT_TAKEN");
		expect(await stored(loser.id)).toEqual(untouched(loser.blockId));
		expect(await row("SELECT COUNT(*) AS total FROM historial_cambio_cita WHERE cita_id = ?", loser.id)).toEqual({ total: 0 });
	});

	it("reprogramación contra reserva simultánea: solo una obtiene el bloque", async () => {
		const mover = await setup();
		const booker = await createStudent();
		const target = await insertBlock(doctor, nextStart());
		const [moved, booked] = await Promise.all([reschedule(mover.student.cookie, mover.id, target), book(booker.cookie, target)]);
		expect([moved.status, booked.status].filter((status) => status === 409)).toHaveLength(1);
		expect(await row("SELECT COUNT(*) AS total FROM cita WHERE bloque_id = ? AND status = 'scheduled'", target)).toEqual({ total: 1 });
	});

	it("moverse sobre otra cita propia → APPOINTMENT_OVERLAP (cruce de citas)", async () => {
		const { student, blockId, id } = await setup();
		const start = nextStart();
		await insertAppointment(student.id, await insertBlock(dental, start));
		const response = await reschedule(student.cookie, id, await insertBlock(doctor, start));
		expect(response.status).toBe(409);
		expect(await errorOf(response)).toMatchObject({ code: "APPOINTMENT_OVERLAP", appointment: { startsAt: start } });
		expect(await stored(id)).toEqual(untouched(blockId));
	});

	it("otra especialidad, bloque no disponible o el mismo bloque → 409 sin cambios", async () => {
		const { student, blockId, id } = await setup();
		const targets = [
			await insertBlock(dental, nextStart()),
			await insertBlock(doctor, nextStart(), { status: "closed" }),
			await insertBlock(doctor, nextStart(), { retired: true }),
			blockId,
		];
		for (const target of targets) {
			const response = await reschedule(student.cookie, id, target);
			expect(response.status).toBe(409);
			expect((await errorOf(response)).code).toBe("SLOT_UNAVAILABLE");
		}
		expect(await stored(id)).toEqual(untouched(blockId));
	});

	it("repetir la misma reprogramación devuelve la cita ya movida", async () => {
		const { student, id } = await setup();
		const target = await insertBlock(doctor, nextStart());
		expect((await reschedule(student.cookie, id, target)).status).toBe(200);
		const retry = await reschedule(student.cookie, id, target);
		expect(retry.status).toBe(200);
		expect(await row("SELECT COUNT(*) AS total FROM historial_cambio_cita WHERE cita_id = ?", id)).toEqual({ total: 1 });
	});

	it("24 h respecto del horario actual: el límite exacto no es tardío y 1 ms menos sí", async () => {
		for (const [lateness, late] of [[0, false], [1, true]] as const) {
			const startsAt = nextStart();
			const { student, id } = await setup(startsAt);
			const target = await insertBlock(doctor, nextStart());
			const result = await rescheduleAppointment(getDb(env), {
				studentId: student.id,
				appointmentId: id,
				input: { blockId: target, version: 1, acknowledgeLate: true },
				now: startsAt - DAY + lateness,
			});
			expect(result.history?.at(-1)?.late).toBe(late);
		}
		const near = await setup(slotAt(3 * 60 * 60_000));
		const response = await reschedule(near.student.cookie, near.id, await insertBlock(doctor, nextStart()));
		expect(response.status).toBe(400);
		expect(await stored(near.id)).toEqual(untouched(near.blockId));
	});

	it("un estudiante suspendido recibe 403 PENALTY_ACTIVE sin cambios", async () => {
		const { student, blockId, id } = await setup();
		await insertPenalty(student.id);
		const response = await reschedule(student.cookie, id, await insertBlock(doctor, nextStart()));
		expect(response.status).toBe(403);
		expect((await errorOf(response)).code).toBe("PENALTY_ACTIVE");
		expect(await stored(id)).toEqual(untouched(blockId));
	});

	it("desde reprogramación requerida vuelve a Programada sin marca de tardía, incluso en el mismo bloque", async () => {
		const { student, blockId, id } = await setup(slotAt(2 * 60 * 60_000), { status: "reschedule_required" });
		const response = await reschedule(student.cookie, id, blockId);
		expect(response.status).toBe(200);
		const result = await json<Appointment>(response);
		expect(result).toMatchObject({ status: "scheduled", rescheduled: true, dbuReason: null });
		expect(result.history?.at(-1)).toMatchObject({ type: "rescheduled", late: false });
	});

	it("versión antigua, cita atendida y cita ajena", async () => {
		const target = await insertBlock(doctor, nextStart());
		const stale = await setup();
		expect((await errorOf(await reschedule(stale.student.cookie, stale.id, target, { version: 7 }))).code).toBe("APPOINTMENT_CHANGED");
		const done = await setup(nextStart(), { status: "attended" });
		expect((await errorOf(await reschedule(done.student.cookie, done.id, target))).code).toBe("APPOINTMENT_NOT_MODIFIABLE");
		const other = await createStudent();
		expect((await reschedule(other.cookie, stale.id, target)).status).toBe(404);
	});

	it("la disponibilidad acepta appointmentId", async () => {
		const { student, id } = await setup();
		const query = `/availability?doctorId=${doctor.id}&weekStart=${utcToLimaParts(Date.now()).date}&appointmentId=${id}`;
		const response = await apiFetch(query, { cookie: student.cookie });
		expect(response.status).toBe(200);
		expect((await json<Availability>(response)).days).toHaveLength(6);
	});
});
