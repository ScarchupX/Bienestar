/** "Es paciente de" y auditoría de denegaciones (FR-028, FR-029). */
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { denyClinical, isPatientOf } from "../../src/worker/services/clinical-access";
import { appointmentAt, auditRows, createSessionDoctor, halfHour, insertConsultation, type SessionDoctor } from "./clinical-helpers";
import { createStudent, DAY, type AppointmentOptions } from "./schedule-helpers";

const now = Date.now();

async function patientWith(offset: number, options: AppointmentOptions & { arrivedAt?: number } = {}, doctor?: SessionDoctor) {
	const owner = doctor ?? (await createSessionDoctor());
	const student = await createStudent();
	const appointment = await appointmentAt(owner, student.id, halfHour(now + offset), options);
	return { owner, student, appointment, result: () => isPatientOf(getDb(env), owner.id, student.id, now) };
}

describe("es paciente de", () => {
	it.each([
		["cita de hoy programada", 0, {}],
		["cita de hoy atendida", 0, { status: "attended" }],
		["programada con llegada", -10 * DAY, { arrivedAt: now - 10 * DAY }],
		["programada de hace 3 días", -3 * DAY, {}],
	] as const)("sí: %s", async (_name, offset, options) => {
		expect(await (await patientWith(offset, options)).result()).toBe(true);
	});

	it.each([
		["cita futura", 3 * DAY, {}],
		["cancelada de hoy", 0, { status: "cancelled" }],
		["reprogramación requerida", 0, { status: "reschedule_required" }],
		["inasistencia de hoy", 0, { status: "no_show" }],
		["programada de hace 5 días", -5 * DAY, {}],
	] as const)("no: %s", async (_name, offset, options) => {
		expect(await (await patientWith(offset, options)).result()).toBe(false);
	});

	it("sí con una consulta propia, aunque cambie de especialidad; no para otro médico", async () => {
		const { owner, student, appointment, result } = await patientWith(-30 * DAY);
		await insertConsultation(appointment.id);
		await env.DB.prepare("UPDATE medico SET especialidad_id = 'esp-topico' WHERE usuario_id = ?").bind(owner.id).run();
		expect(await result()).toBe(true);
		const other = await createSessionDoctor();
		expect(await isPatientOf(getDb(env), other.id, student.id, now)).toBe(false);
	});

	it("la denegación queda auditada y responde sin revelar nada", async () => {
		const doctor = await createSessionDoctor();
		await expect(denyClinical(getDb(env), { actorId: doctor.id, resourceType: "record", resourceId: "x", now })).rejects.toMatchObject({
			code: "CLINICAL_ACCESS_DENIED",
		});
		expect(await auditRows(doctor.id)).toMatchObject([{ action: "denied", resource_type: "record", estudiante_id: null }]);
	});
});
