/** RN07 / FR-018: cruce de citas y una sola cita activa por especialidad (CU-05). */
import type { ApiErrorBody } from "@shared/errors";
import { beforeAll, describe, expect, it } from "vitest";
import { json } from "./helpers";
import {
	book,
	createDoctor,
	createStudent,
	DAY,
	insertAppointment,
	insertBlock,
	row,
	seedSpecialty,
	slotAt,
	type TestDoctor,
} from "./schedule-helpers";

let medicine: TestDoctor;
let dental: TestDoctor;
let offset = 2;
const nextStart = () => slotAt((offset += 1) * DAY);

beforeAll(async () => {
	medicine = await createDoctor();
	dental = await createDoctor({ specialtyId: await seedSpecialty("esp-odontologia", "Odontología") });
});

describe("cruce de citas", () => {
	it("misma fecha y hora en otra especialidad → APPOINTMENT_OVERLAP con la cita que lo impide", async () => {
		const student = await createStudent();
		const start = nextStart();
		expect((await book(student.cookie, await insertBlock(medicine, start))).status).toBe(201);
		const response = await book(student.cookie, await insertBlock(dental, start));
		expect(response.status).toBe(409);
		const { error } = await json<ApiErrorBody>(response);
		expect(error.code).toBe("APPOINTMENT_OVERLAP");
		expect(error.appointment).toMatchObject({ startsAt: start, status: "scheduled", specialty: "Medicina General" });
	});

	it.each(["scheduled", "reschedule_required"] as const)("segunda cita en la especialidad con la primera en %s → SPECIALTY_LIMIT", async (status) => {
		const student = await createStudent();
		const first = await insertAppointment(student.id, await insertBlock(medicine, nextStart()), { status });
		const response = await book(student.cookie, await insertBlock(medicine, nextStart()));
		expect(response.status).toBe(409);
		const { error } = await json<ApiErrorBody>(response);
		expect(error.code).toBe("SPECIALTY_LIMIT");
		expect(error.appointment?.id).toBe(first);
	});

	it("se permite si la primera está cancelada o ya empezó", async () => {
		const cancelled = await createStudent();
		await insertAppointment(cancelled.id, await insertBlock(medicine, nextStart()), { status: "cancelled" });
		expect((await book(cancelled.cookie, await insertBlock(medicine, nextStart()))).status).toBe(201);

		const past = await createStudent();
		await insertAppointment(past.id, await insertBlock(medicine, slotAt(-2 * DAY)));
		expect((await book(past.cookie, await insertBlock(medicine, nextStart()))).status).toBe(201);
	});

	it("dos reservas simultáneas que incumplen RN07 dejan una sola", async () => {
		const student = await createStudent();
		const blocks = [await insertBlock(medicine, nextStart()), await insertBlock(medicine, nextStart())];
		const responses = await Promise.all(blocks.map((blockId) => book(student.cookie, blockId)));
		expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
		expect(await row("SELECT COUNT(*) AS total FROM cita WHERE estudiante_id = ?", student.id)).toEqual({ total: 1 });
	});
});
