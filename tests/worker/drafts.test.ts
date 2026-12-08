/** Ficha y borrador (FR-008, FR-016; research R9). */
import type { AttentionForm } from "@shared/clinical";
import type { ApiErrorBody } from "@shared/errors";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { deleteExpiredDrafts } from "../../src/worker/services/drafts";
import { appointmentAt, auditRows, createSessionDoctor, halfHour, insertConsultation, waitingPatient } from "./clinical-helpers";
import { apiFetch, json } from "./helpers";
import { createStudent, DAY, row } from "./schedule-helpers";

const TAB_A = "11111111-1111-4111-8111-111111111111";
const TAB_B = "22222222-2222-4222-8222-222222222222";

const put = (cookie: string, id: string, version: number, editorId: string, content: unknown = { symptoms: "a" }) =>
	apiFetch(`/doctor/appointments/${id}/draft`, { method: "PUT", cookie, body: { content, version, editorId } });
const form = (cookie: string, id: string) => apiFetch(`/doctor/appointments/${id}/attention`, { cookie });
const code = async (response: Response) => (await json<ApiErrorBody>(response)).error.code;

describe("ficha y borrador", () => {
	it("entrega la ficha con los datos del estudiante y el borrador a medio escribir", async () => {
		const { doctor, student, appointment } = await waitingPatient();
		await env.DB.prepare("UPDATE cita SET reason = 'Motivo de reserva' WHERE id = ?").bind(appointment.id).run();
		const empty = await json<AttentionForm>(await form(doctor.cookie, appointment.id));
		expect(empty).toMatchObject({ appointmentId: appointment.id, bookingReason: "Motivo de reserva", draft: null });
		expect(empty.student).toMatchObject({ id: student.id, recordNumber: expect.stringMatching(/^HC-\d{4}-\d{4,}$/) as string });
		expect(empty.student.school).toBeTruthy();

		const content = { vitals: { temperature: 99 }, prescriptionItems: [{ dose: "1" }] };
		expect((await put(doctor.cookie, appointment.id, 0, TAB_A, content)).status).toBe(200);
		expect((await json<AttentionForm>(await form(doctor.cookie, appointment.id))).draft).toMatchObject({ content, version: 1 });
	});

	it("rechaza otra pestaña con versión antigua y acepta el reintento de la misma", async () => {
		const { doctor, appointment } = await waitingPatient();
		await put(doctor.cookie, appointment.id, 0, TAB_A);
		const stale = await put(doctor.cookie, appointment.id, 0, TAB_B, { symptoms: "otro" });
		expect([stale.status, await code(stale)]).toEqual([409, "DRAFT_STALE"]);
		const retry = await put(doctor.cookie, appointment.id, 0, TAB_A, { symptoms: "reintento" });
		expect(await json(retry)).toMatchObject({ version: 2 });
		expect((await put(doctor.cookie, appointment.id, 2, TAB_B)).status).toBe(200);
	});

	it("exige llegada y consulta sin guardar", async () => {
		const doctor = await createSessionDoctor();
		const pending = await appointmentAt(doctor, (await createStudent()).id, halfHour(Date.now()));
		expect(await code(await form(doctor.cookie, pending.id))).toBe("ATTENTION_NOT_ALLOWED");
		expect(await code(await put(doctor.cookie, pending.id, 0, TAB_A))).toBe("ATTENTION_NOT_ALLOWED");
		const { appointment } = await waitingPatient(doctor);
		await insertConsultation(appointment.id);
		expect(await code(await form(doctor.cookie, appointment.id))).toBe("CONSULTATION_ALREADY_SAVED");
		expect(await code(await put(doctor.cookie, appointment.id, 0, TAB_A))).toBe("CONSULTATION_ALREADY_SAVED");
	});

	it("una cita ajena o inexistente responde el mismo 404 y queda auditada", async () => {
		const { appointment, student } = await waitingPatient();
		const other = await createSessionDoctor();
		const foreign = await form(other.cookie, appointment.id);
		const missing = await form(other.cookie, "no-existe");
		expect(foreign.status).toBe(404);
		expect(await foreign.json()).toEqual(await missing.json());
		expect(await auditRows(other.id)).toMatchObject([
			{ action: "denied", resource_type: "appointment", resource_id: appointment.id, estudiante_id: student.id },
			{ action: "denied", resource_id: "no-existe", estudiante_id: null },
		]);
	});

	it("el cron borra solo los borradores sin llegada con el plazo vencido", async () => {
		const doctor = await createSessionDoctor();
		const insert = async (daysAgo: number, arrivedAt?: number) => {
			const { id } = await appointmentAt(doctor, (await createStudent()).id, halfHour(Date.now() - daysAgo * DAY), { arrivedAt });
			await env.DB.prepare("INSERT INTO borrador_consulta VALUES (?, ?, '{}', 1, 'e', 1)").bind(id, doctor.id).run();
			return id;
		};
		const expired = await insert(5);
		const recent = await insert(1);
		const waiting = await insert(6, Date.now());
		await deleteExpiredDrafts(getDb(env), Date.now());
		const exists = async (id: string) => (await row("SELECT 1 AS n FROM borrador_consulta WHERE cita_id = ?", id)) !== null;
		expect([await exists(expired), await exists(recent), await exists(waiting)]).toEqual([false, true, true]);
	});
});
