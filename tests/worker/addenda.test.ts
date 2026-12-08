/** Adendas a una consulta propia (FR-019, FR-034). */
import type { Addendum, Consultation } from "@shared/clinical";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { auditRows, insertConsultation, waitingPatient } from "./clinical-helpers";
import { apiFetch, json } from "./helpers";

async function setup() {
	const { doctor, appointment } = await waitingPatient();
	const id = await insertConsultation(appointment.id);
	const add = (text: string) => apiFetch(`/doctor/consultations/${id}/addenda`, { cookie: doctor.cookie, body: { text } });
	const view = async () => json<Consultation>(await apiFetch(`/doctor/consultations/${id}`, { cookie: doctor.cookie }));
	return { doctor, id, add, view };
}

describe("adendas", () => {
	it("se agrega con autor y fecha, sin cambiar la consulta, y queda auditada", async () => {
		const { doctor, id, add, view } = await setup();
		const before = await view();
		const response = await add("  Nota ficticia posterior  ");
		expect(response.status).toBe(201);
		const addendum = await json<Addendum>(response);
		expect(addendum).toMatchObject({ text: "Nota ficticia posterior", kind: "manual", createdAt: expect.any(Number) as number });
		expect(addendum.authorName).toBeTruthy();
		expect(await view()).toEqual({ ...before, addenda: [addendum] });
		expect(await auditRows(doctor.id)).toContainEqual(
			expect.objectContaining({ action: "addendum_added", resource_type: "consultation", resource_id: id }),
		);
	});

	it("exige de 5 a 1000 caracteres", async () => {
		const { add, view } = await setup();
		for (const text of ["abcd", "     ", "a".repeat(1001)]) expect((await add(text)).status).toBe(400);
		expect((await view()).addenda).toEqual([]);
		expect((await add("a".repeat(1000))).status).toBe(201);
	});

	it("sigue permitida si el médico cambia de especialidad", async () => {
		const { doctor, add } = await setup();
		await env.DB.prepare(
			"UPDATE medico SET especialidad_id = (SELECT id FROM especialidad WHERE id <> medico.especialidad_id LIMIT 1) WHERE usuario_id = ?",
		)
			.bind(doctor.id)
			.run();
		expect((await add("Nota tras el cambio")).status).toBe(201);
	});
});
