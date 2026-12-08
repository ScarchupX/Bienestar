/** Antecedentes del paciente: edición con auditoría y control de versión (FR-025, FR-026). */
import type { Antecedents } from "@shared/clinical";
import type { ApiErrorBody } from "@shared/errors";
import { describe, expect, it } from "vitest";
import { auditRows, waitingPatient } from "./clinical-helpers";
import { apiFetch, json } from "./helpers";

const FIELDS = {
	bloodType: "O+",
	allergies: "Alergia ficticia",
	clinicalRisk: null,
	riskNote: null,
	vaccination: null,
	vaccinationNote: null,
};

async function setup() {
	const { doctor, student } = await waitingPatient();
	const put = (body: unknown) =>
		apiFetch(`/doctor/patients/${student.id}/antecedents`, { method: "PUT", cookie: doctor.cookie, body });
	const changes = async () => (await auditRows(doctor.id)).filter((row) => row.action === "antecedent_changed");
	return { doctor, student, put, changes };
}

describe("edición de antecedentes", () => {
	it("guarda quién y cuándo, con una fila de auditoría por campo modificado", async () => {
		const { student, put, changes } = await setup();
		const response = await put({ ...FIELDS, version: 1 });
		expect(response.status).toBe(200);
		const saved = await json<Antecedents>(response);
		expect(saved).toMatchObject({ ...FIELDS, version: 2 });
		expect(saved.updatedAt).toEqual(expect.any(Number));
		expect(saved.updatedByName).toBeTruthy();
		expect(await changes()).toMatchObject([
			{ field: "bloodType", old_value: null, new_value: "O+", estudiante_id: student.id, resource_type: "antecedent" },
			{ field: "allergies", old_value: null, new_value: "Alergia ficticia" },
		]);

		await put({ ...FIELDS, allergies: "", version: 2 });
		expect((await changes()).slice(2)).toMatchObject([{ field: "allergies", old_value: "Alergia ficticia", new_value: null }]);
	});

	it("una versión antigua no sobrescribe", async () => {
		const { put, changes } = await setup();
		await put({ ...FIELDS, version: 1 });
		const stale = await put({ ...FIELDS, bloodType: "A-", version: 1 });
		expect(stale.status).toBe(409);
		expect((await json<ApiErrorBody>(stale)).error.code).toBe("ANTECEDENTS_CHANGED");
		expect(await changes()).toHaveLength(2);
	});

	it("sin cambios no sube la versión ni audita", async () => {
		const { put, changes } = await setup();
		await put({ ...FIELDS, version: 1 });
		expect(await json<Antecedents>(await put({ ...FIELDS, version: 2 }))).toMatchObject({ version: 2 });
		expect(await changes()).toHaveLength(2);
	});

	it.each([
		["grupo fuera de la lista", { bloodType: "Z+" }],
		["riesgo fuera de la lista", { clinicalRisk: "extreme" }],
		["alergias demasiado largas", { allergies: "a".repeat(501) }],
		["nota demasiado larga", { riskNote: "a".repeat(201) }],
	])("rechaza %s", async (_name, override) => {
		const { put, changes } = await setup();
		expect((await put({ ...FIELDS, ...override, version: 1 })).status).toBe(400);
		expect(await changes()).toEqual([]);
	});
});
