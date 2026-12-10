/** Receta digital: emisión, complementaria, anulación e impresión (FR-020 a FR-023; RN12). */
import type { Consultation, PrintablePrescription, Prescription, SavedConsultation } from "@shared/clinical";
import type { ApiErrorBody } from "@shared/errors";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { auditRows, insertMedication, waitingPatient } from "./clinical-helpers";
import { insertLot } from "./dbu-helpers";
import { apiFetch, json } from "./helpers";
import { DAY, row } from "./schedule-helpers";

const TAB = "11111111-1111-4111-8111-111111111111";

const item = (medicationId: string) => ({ medicationId, dose: "1 tableta", frequency: "cada 8 horas", duration: "3 días", quantity: 9 });

const consultation = (items: unknown[]) => ({
	symptoms: "Síntoma ficticio",
	observations: "Observación ficticia",
	instructions: "Indicación ficticia",
	primaryDiagnosis: { code: "J00", type: "definitive" },
	prescriptionItems: items,
	draftVersion: 0,
	editorId: TAB,
});

const code = async (response: Response) => (await json<ApiErrorBody>(response)).error.code;

async function saved(items?: unknown[]) {
	const waiting = await waitingPatient();
	const medicationId = await insertMedication();
	const response = await apiFetch(`/doctor/appointments/${waiting.appointment.id}/consultation`, {
		cookie: waiting.doctor.cookie,
		body: consultation(items ?? [item(medicationId)]),
	});
	expect(response.status).toBe(201);
	return { ...waiting, medicationId, result: await json<SavedConsultation>(response) };
}

type Saved = Awaited<ReturnType<typeof saved>>;

const complementary = (owner: Saved, medicationId: string, requestId: string = crypto.randomUUID()) =>
	apiFetch(`/doctor/consultations/${owner.result.consultationId}/prescriptions`, {
		cookie: owner.doctor.cookie,
		body: { requestId, items: [item(medicationId)] },
	});

const annul = (cookie: string, id: string, reason = "Error en la dosis ficticia") =>
	apiFetch(`/doctor/prescriptions/${id}/annul`, { cookie, body: { reason } });

const view = async (owner: Saved) =>
	json<Consultation>(await apiFetch(`/doctor/consultations/${owner.result.consultationId}`, { cookie: owner.doctor.cookie }));

describe("receta de la consulta", () => {
	it("se emite con código, acepta stock bajo y no descuenta stock", async () => {
		const low = await insertMedication({ stock: 0, minStock: 5 });
		const { result, doctor } = await saved([item(low)]);
		expect(result.prescription!.code).toMatch(/^R-\d{4}-\d{5}$/);
		expect(await row("SELECT COUNT(*) AS n FROM movimiento_inventario WHERE medicamento_id = ?", low)).toEqual({ n: 0 });
		expect((await auditRows(doctor.id)).map((entry) => entry.action)).toContain("prescription_issued");
	});

	it("sin ítems no hay receta", async () => {
		expect((await saved([])).result.prescription).toBeNull();
	});

	it("un medicamento vencido o inexistente no guarda nada", async () => {
		const { doctor, appointment } = await waitingPatient();
		const expired = await insertMedication({ name: "Vencido ficticio", expiresAt: Date.now() - 1 });
		const send = (items: unknown[]) =>
			apiFetch(`/doctor/appointments/${appointment.id}/consultation`, { cookie: doctor.cookie, body: consultation(items) });
		const response = await send([item(expired)]);
		expect((await json<ApiErrorBody>(response)).error).toMatchObject({
			code: "MEDICATION_EXPIRED",
			message: "El medicamento Vencido ficticio está vencido.",
		});
		expect(await code(await send([item("no-existe")]))).toBe("VALIDATION_ERROR");
		expect(await row("SELECT status FROM cita WHERE id = ?", appointment.id)).toEqual({ status: "scheduled" });
	});

	it("se receta con algún lote vigente aunque otro esté vencido (FR-019b)", async () => {
		const medicationId = await insertMedication({ expiresAt: Date.now() - 1 });
		await insertLot(medicationId, { quantity: 1 });
		expect((await saved([item(medicationId)])).result.prescription).not.toBeNull();
	});

	it("la consulta se devuelve completa y la receta trae los datos de la hoja impresa", async () => {
		const owner = await saved();
		const detail = await view(owner);
		expect(detail).toMatchObject({
			symptoms: "Síntoma ficticio",
			instructions: "Indicación ficticia",
			vitals: null,
			restCertificate: null,
			addenda: [],
			diagnoses: [{ rank: "primary", code: "J00" }],
			actions: { canAddAddendum: true, canAddPrescription: true },
			prescriptions: [{ kind: "primary", canAnnul: true, annulment: null, items: [{ medicationId: owner.medicationId, quantity: 9 }] }],
		});
		const printable = await json<PrintablePrescription>(
			await apiFetch(`/doctor/prescriptions/${owner.result.prescription!.id}`, { cookie: owner.doctor.cookie }),
		);
		expect(printable).toMatchObject({
			code: owner.result.prescription!.code,
			kind: "primary",
			recordNumber: expect.stringMatching(/^HC-/) as string,
			appointmentCode: detail.appointmentCode,
			student: { studentCode: expect.any(String) as string },
			doctor: { licenseNumber: expect.any(String) as string, specialty: expect.any(String) as string },
		});
		// La hoja impresa no lleva diagnóstico (feature 004, FR-019c).
		expect(JSON.stringify(printable)).not.toMatch(/primaryDiagnosis|J00/);
		expect((await auditRows(owner.doctor.id)).filter((entry) => entry.action === "viewed").map((entry) => entry.resource_type)).toEqual([
			"consultation",
			"prescription",
		]);
	});
});

describe("receta complementaria", () => {
	it("máximo 2 vigentes; repetir requestId devuelve la misma y deja adenda", async () => {
		const owner = await saved();
		const requestId = crypto.randomUUID();
		const first = await complementary(owner, owner.medicationId, requestId);
		expect(first.status).toBe(201);
		const issued = await json<Prescription>(first);
		const repeated = await complementary(owner, owner.medicationId, requestId);
		expect([repeated.status, (await json<Prescription>(repeated)).id]).toEqual([200, issued.id]);

		const second = await json<Prescription>(await complementary(owner, owner.medicationId));
		expect(await code(await complementary(owner, owner.medicationId))).toBe("PRESCRIPTION_LIMIT");
		await annul(owner.doctor.cookie, second.id);
		expect((await complementary(owner, owner.medicationId)).status).toBe(201);

		const detail = await view(owner);
		expect(detail.symptoms).toBe("Síntoma ficticio");
		expect(detail.addenda.map((addendum) => addendum.text)).toContain(`Receta complementaria ${issued.code} emitida.`);
		expect(detail.actions.canAddPrescription).toBe(false);
	});

	it("vence al cuarto día desde que se guardó la consulta", async () => {
		const owner = await saved();
		// La consulta es de solo lectura: se prueba el plazo con otra insertada con fecha antigua.
		const old = await waitingPatient(owner.doctor);
		await env.DB.prepare(
			`INSERT INTO consulta (id, cita_id, estudiante_id, medico_id, appointment_starts_at, registered_at, late_record, symptoms, observations)
			 SELECT 'k-antigua', id, estudiante_id, medico_id, starts_at, ?, 0, 'x', 'x' FROM cita WHERE id = ?`,
		)
			.bind(Date.now() - 5 * DAY, old.appointment.id)
			.run();
		const response = await complementary({ ...owner, result: { ...owner.result, consultationId: "k-antigua" } }, owner.medicationId);
		expect(await code(response)).toBe("PRESCRIPTION_WINDOW_CLOSED");
	});
});

describe("anulación", () => {
	it("solo una vez, con motivo, adenda y auditoría", async () => {
		const owner = await saved();
		const id = owner.result.prescription!.id;
		expect(await code(await annul(owner.doctor.cookie, id, "no"))).toBe("VALIDATION_ERROR");
		const response = await annul(owner.doctor.cookie, id);
		expect(await json<Prescription>(response)).toMatchObject({ annulment: { reason: "Error en la dosis ficticia" }, canAnnul: false });
		expect(await code(await annul(owner.doctor.cookie, id))).toBe("PRESCRIPTION_NOT_ANNULLABLE");
		expect((await view(owner)).addenda).toMatchObject([{ kind: "prescription_annulled" }]);
		expect((await auditRows(owner.doctor.id)).map((entry) => entry.action)).toContain("prescription_annulled");
	});
});
