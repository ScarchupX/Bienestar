/** CU-05 (RF07): reserva, código correlativo, historial y validaciones. */
import type { Appointment } from "@shared/appointments";
import { utcToLimaParts } from "@shared/datetime";
import type { ApiErrorBody } from "@shared/errors";
import { beforeAll, describe, expect, it } from "vitest";
import { apiFetch, json } from "./helpers";
import { book, createDoctor, createStudent, DAY, insertBlock, row, slotAt, type TestDoctor } from "./schedule-helpers";

let doctor: TestDoctor;
let offset = 2;
const nextStart = () => slotAt((offset += 1) * DAY);

beforeAll(async () => {
	doctor = await createDoctor();
});

describe("reserva", () => {
	it("201 con código correlativo por año, datos de la cita e historial 'booked'", async () => {
		const [first, second] = [await createStudent(), await createStudent()];
		const start = nextStart();
		const response = await book(first.cookie, await insertBlock(doctor, start), { reason: "  Dolor de cabeza  " });
		expect(response.status).toBe(201);
		const appointment = await json<Appointment>(response);
		const year = utcToLimaParts(Date.now()).year;
		expect(appointment.code).toMatch(new RegExp(`^C-${year}-\\d{5}$`));
		expect(appointment).toMatchObject({
			status: "scheduled",
			startsAt: start,
			reason: "Dolor de cabeza",
			rescheduled: false,
			version: 1,
			actions: { canCancel: true, canReschedule: true, canPrintTicket: true, wouldBeLate: false, blockedByPenalty: null },
		});
		expect(appointment.history?.map((entry) => entry.type)).toEqual(["booked"]);

		const next = await json<Appointment>(await book(second.cookie, await insertBlock(doctor, nextStart())));
		expect(Number(next.code.slice(-5))).toBe(Number(appointment.code.slice(-5)) + 1);
	});

	it("valida la aceptación del reglamento y el largo del motivo", async () => {
		const student = await createStudent();
		const blockId = await insertBlock(doctor, nextStart());
		for (const body of [{ blockId }, { blockId, acceptRules: false }, { blockId, acceptRules: true, reason: "x".repeat(301) }]) {
			const response = await apiFetch("/me/appointments", { method: "POST", cookie: student.cookie, body });
			expect(response.status).toBe(400);
		}
		expect(await row("SELECT COUNT(*) AS total FROM cita WHERE estudiante_id = ?", student.id)).toEqual({ total: 0 });
	});

	it("bloque cerrado, retirado, iniciado, inexistente o de médico no activo → SLOT_UNAVAILABLE", async () => {
		const student = await createStudent();
		const suspended = await createDoctor({ status: "suspended" });
		const blocks = [
			await insertBlock(doctor, nextStart(), { status: "closed" }),
			await insertBlock(doctor, nextStart(), { retired: true }),
			await insertBlock(doctor, slotAt(-DAY)),
			await insertBlock(suspended, nextStart()),
			"no-existe",
		];
		for (const blockId of blocks) {
			const response = await book(student.cookie, blockId);
			expect(response.status).toBe(409);
			expect((await json<ApiErrorBody>(response)).error.code).toBe("SLOT_UNAVAILABLE");
		}
	});

	it("permite reservar a menos de 24 horas y avisa que un cambio sería tardío", async () => {
		const student = await createStudent();
		const response = await book(student.cookie, await insertBlock(doctor, slotAt(2 * 60 * 60_000)));
		expect(response.status).toBe(201);
		expect((await json<Appointment>(response)).actions.wouldBeLate).toBe(true);
	});

	it("el detalle es solo de su dueño: la cita ajena responde 404", async () => {
		const [owner, other] = [await createStudent(), await createStudent()];
		const { id } = await json<Appointment>(await book(owner.cookie, await insertBlock(doctor, nextStart())));
		expect((await apiFetch(`/me/appointments/${id}`, { cookie: owner.cookie })).status).toBe(200);
		expect((await apiFetch(`/me/appointments/${id}`, { cookie: other.cookie })).status).toBe(404);
	});
});
