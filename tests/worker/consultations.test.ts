/** Guardar Consulta, catálogos y constancia (FR-012, FR-015, FR-017, FR-018, FR-023a). */
import { restEndsAt, type ClinicalCatalogs, type PrintableCertificate, type SavedConsultation } from "@shared/clinical";
import type { ApiErrorBody } from "@shared/errors";
import { consultationSchema } from "@shared/schemas/clinical";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { saveConsultation } from "../../src/worker/services/consultations";
import { auditRows, createSessionDoctor, insertMedication, waitingPatient } from "./clinical-helpers";
import { apiFetch, json } from "./helpers";
import { DAY, row } from "./schedule-helpers";

const TAB_A = "11111111-1111-4111-8111-111111111111";
const TAB_B = "22222222-2222-4222-8222-222222222222";

const full = {
	vitals: { bpSystolic: 120, bpDiastolic: 80, temperature: 36.8, weight: 60.5, height: 165 },
	symptoms: "Síntoma ficticio",
	physicalExam: "Examen ficticio",
	primaryDiagnosis: { code: "J00", type: "definitive" },
	secondaryDiagnosis: { code: "R51", type: "presumptive" },
	instructions: "Reposo ficticio",
	treatmentDays: 5,
	observations: "Observación ficticia",
	restCertificate: true,
	draftVersion: 0,
	editorId: TAB_A,
};

const post = (cookie: string, id: string, body: unknown = full) =>
	apiFetch(`/doctor/appointments/${id}/consultation`, { cookie, body });
const code = async (response: Response) => (await json<ApiErrorBody>(response)).error.code;
const dmCount = async () => (await row<{ n: number }>("SELECT coalesce(sum(last_number), 0) AS n FROM contador_clinico WHERE kind = 'DM'"))!.n;
const draft = (appointmentId: string, doctorId: string, version: number, editor: string) =>
	env.DB.prepare("INSERT INTO borrador_consulta VALUES (?, ?, '{}', ?, ?, 1)").bind(appointmentId, doctorId, version, editor).run();

describe("catálogos clínicos", () => {
	it("marca stock bajo con disponible igual o menor que el mínimo y vencido si todo está vencido", async () => {
		const doctor = await createSessionDoctor();
		const low = await insertMedication({ stock: 9, minStock: 10 });
		const equal = await insertMedication({ stock: 10, minStock: 10 });
		const above = await insertMedication({ stock: 11, minStock: 10 });
		const empty = await insertMedication({ stock: 0 });
		const expired = await insertMedication({ expiresAt: Date.now() - 1 });
		const catalogs = await json<ClinicalCatalogs>(await apiFetch("/doctor/clinical-catalogs", { cookie: doctor.cookie }));
		expect(catalogs.diagnoses.length).toBeGreaterThanOrEqual(60);
		const flags = (id: string) => catalogs.medications.find((item) => item.id === id);
		expect(flags(low)).toMatchObject({ lowStock: true, expired: false });
		expect(flags(equal)).toMatchObject({ lowStock: true });
		expect(flags(above)).toMatchObject({ lowStock: false });
		expect(flags(empty)).toMatchObject({ lowStock: true, expired: false });
		// Lo vencido no cuenta como disponible.
		expect(flags(expired)).toMatchObject({ expired: true, lowStock: true });
	});
});

describe("Guardar Consulta", () => {
	it("registra todo en una sola operación y la cita queda Atendida", async () => {
		const { doctor, appointment, student } = await waitingPatient();
		await draft(appointment.id, doctor.id, 1, TAB_A);
		const response = await post(doctor.cookie, appointment.id);
		expect(response.status).toBe(201);
		const saved = await json<SavedConsultation>(response);
		expect(saved).toMatchObject({ prescription: null, restCertificate: { code: expect.stringMatching(/^DM-\d{4}-\d{5}$/) as string } });

		expect(await row("SELECT status FROM cita WHERE id = ?", appointment.id)).toEqual({ status: "attended" });
		expect(
			await row(
				`SELECT k.late_record AS late, k.appointment_starts_at AS startsAt, s.temperature_tenths AS temp, s.weight_tenths AS weight,
					t.duration_days AS days, (SELECT group_concat(code) FROM diagnostico d WHERE d.consulta_id = k.id) AS codes
				FROM consulta k JOIN signos_vitales s ON s.consulta_id = k.id JOIN tratamiento t ON t.consulta_id = k.id WHERE k.id = ?`,
				saved.consultationId,
			),
		).toMatchObject({ late: 0, startsAt: appointment.startsAt, temp: 368, weight: 605, days: 5, codes: expect.stringContaining("J00") as string });
		expect(await row("SELECT 1 AS n FROM borrador_consulta WHERE cita_id = ?", appointment.id)).toBeNull();
		const waiting = await json<{ items: unknown[] }>(await apiFetch("/doctor/waiting", { cookie: doctor.cookie }));
		expect(waiting.items).toEqual([]);
		expect((await auditRows(doctor.id)).map((entry) => [entry.action, entry.estudiante_id])).toEqual([
			["consultation_saved", student.id],
			["certificate_issued", student.id],
		]);

		const certificate = await json<PrintableCertificate>(
			await apiFetch(`/doctor/rest-certificates/${saved.restCertificate!.id}`, { cookie: doctor.cookie }),
		);
		expect(certificate).toMatchObject({ startsAt: appointment.startsAt, endsAt: restEndsAt(appointment.startsAt) });
		expect(Object.keys(certificate).sort()).toEqual(["code", "doctor", "endsAt", "id", "issuedAt", "startsAt", "student"]);
		expect((await auditRows(doctor.id)).at(-1)).toMatchObject({ action: "viewed", resource_type: "certificate" });
	});

	it("devuelve los mensajes de FR-015 y rechaza un código fuera del catálogo", async () => {
		const { doctor, appointment } = await waitingPatient();
		const error = async (body: unknown) => (await json<ApiErrorBody>(await post(doctor.cookie, appointment.id, body))).error;
		expect(await error({ ...full, symptoms: " " })).toMatchObject({ code: "VALIDATION_ERROR", message: "Faltan completar síntomas u observaciones" });
		expect(await error({ ...full, primaryDiagnosis: undefined })).toMatchObject({ message: "Selecciona el diagnóstico principal (CIE-10)" });
		const unknown = await error({ ...full, primaryDiagnosis: { code: "ZZZ", type: "definitive" } });
		expect(unknown.fields).toHaveProperty(["primaryDiagnosis.code"]);
		expect(await row("SELECT status FROM cita WHERE id = ?", appointment.id)).toEqual({ status: "scheduled" });
	});

	it("una cita admite una sola consulta, también con dos guardados a la vez", async () => {
		const { doctor, appointment } = await waitingPatient();
		const before = await dmCount();
		const results = await Promise.all([post(doctor.cookie, appointment.id), post(doctor.cookie, appointment.id)]);
		expect(results.map((response) => response.status).sort()).toEqual([201, 409]);
		expect(await code(await post(doctor.cookie, appointment.id))).toBe("CONSULTATION_ALREADY_SAVED");
		expect(await row("SELECT count(*) AS n FROM consulta WHERE cita_id = ?", appointment.id)).toEqual({ n: 1 });
		// El intento rechazado no consume un número de constancia.
		expect(await dmCount()).toBe(before + 1);
	});

	it("respeta el borrador: otra pestaña lo bloquea y la propia no", async () => {
		const { doctor, appointment } = await waitingPatient();
		await draft(appointment.id, doctor.id, 3, TAB_B);
		expect(await code(await post(doctor.cookie, appointment.id, { ...full, draftVersion: 2 }))).toBe("DRAFT_STALE");
		expect((await post(doctor.cookie, appointment.id, { ...full, draftVersion: 2, editorId: TAB_B })).status).toBe(201);
	});

	it("exige llegada y médico activo", async () => {
		const first = await waitingPatient();
		await env.DB.prepare("UPDATE cita SET arrived_at = NULL WHERE id = ?").bind(first.appointment.id).run();
		expect(await code(await post(first.doctor.cookie, first.appointment.id))).toBe("ATTENTION_NOT_ALLOWED");

		const second = await waitingPatient();
		await env.DB.prepare("UPDATE usuario SET status = 'suspended' WHERE id = ?").bind(second.doctor.id).run();
		await expect(save(second, Date.now())).rejects.toMatchObject({ code: "ATTENTION_NOT_ALLOWED" });
	});

	it("días después queda como registro tardío y la constancia cuenta desde la cita", async () => {
		const waiting = await waitingPatient();
		const saved = await save(waiting, waiting.appointment.startsAt + 2 * DAY);
		expect(
			await row(
				"SELECT k.late_record AS late, k.appointment_starts_at AS attended, d.starts_at AS restFrom, d.ends_at AS restTo FROM consulta k JOIN descanso_medico d ON d.consulta_id = k.id WHERE k.id = ?",
				saved.consultationId,
			),
		).toEqual({
			late: 1,
			attended: waiting.appointment.startsAt,
			restFrom: waiting.appointment.startsAt,
			restTo: restEndsAt(waiting.appointment.startsAt),
		});
	});
});

function save({ doctor, appointment }: Awaited<ReturnType<typeof waitingPatient>>, now: number) {
	const { draftVersion, editorId, ...input } = full;
	return saveConsultation(getDb(env), {
		doctorId: doctor.id,
		appointmentId: appointment.id,
		input: consultationSchema.parse(input),
		draftVersion,
		editorId,
		now,
	});
}
