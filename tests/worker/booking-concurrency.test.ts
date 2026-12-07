/** RN08 / SC-003: doble reserva simultánea del mismo bloque (CU-05). */
import type { Appointment } from "@shared/appointments";
import type { ApiErrorBody } from "@shared/errors";
import { describe, expect, it } from "vitest";
import { json } from "./helpers";
import { book, createDoctor, createStudent, DAY, insertBlock, row, slotAt } from "./schedule-helpers";

const counts = (blockId: string) =>
	row<{ appointments: number; history: number }>(
		`SELECT COUNT(*) AS appointments, (SELECT COUNT(*) FROM historial_cambio_cita h JOIN cita c2 ON c2.id = h.cita_id WHERE c2.bloque_id = ?1) AS history
		 FROM cita WHERE bloque_id = ?1`,
		blockId,
	);

describe("doble reserva simultánea", () => {
	it("50 estudiantes a la vez: un 201, 49 SLOT_TAKEN y una sola cita", { timeout: 60_000 }, async () => {
		const doctor = await createDoctor();
		const blockId = await insertBlock(doctor, slotAt(3 * DAY));
		const students = [];
		for (let index = 0; index < 50; index += 1) students.push(await createStudent());

		const responses = await Promise.all(students.map((student) => book(student.cookie, blockId)));
		expect(responses.filter((response) => response.status === 201)).toHaveLength(1);
		const rejected = responses.filter((response) => response.status === 409);
		expect(rejected).toHaveLength(49);
		for (const response of rejected) {
			const { error } = await json<ApiErrorBody>(response);
			expect(error).toMatchObject({ code: "SLOT_TAKEN", message: "El horario seleccionado acaba de ser reservado. Elige otro." });
		}
		expect(await counts(blockId)).toEqual({ appointments: 1, history: 1 });
	});

	it("doble clic y reintento del mismo estudiante devuelven la misma cita sin duplicar", async () => {
		const doctor = await createDoctor();
		const blockId = await insertBlock(doctor, slotAt(4 * DAY));
		const student = await createStudent();
		const both = await Promise.all([book(student.cookie, blockId), book(student.cookie, blockId)]);
		expect(both.map((response) => response.status).sort()).toEqual([200, 201]);
		const again = await book(student.cookie, blockId);
		expect(again.status).toBe(200);
		const ids = await Promise.all([...both, again].map(async (response) => (await json<Appointment>(response)).id));
		expect(new Set(ids).size).toBe(1);
		expect(await counts(blockId)).toEqual({ appointments: 1, history: 1 });
	});
});
