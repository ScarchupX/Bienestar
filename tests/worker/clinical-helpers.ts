/** Utilidades de las pruebas clínicas (feature 003). Datos ficticios. */
import { env } from "cloudflare:workers";
import { loginAs } from "./helpers";
import { createDoctor, createStudent, HALF_HOUR, insertAppointment, insertBlock, type AppointmentOptions, type TestDoctor } from "./schedule-helpers";

export type SessionDoctor = TestDoctor & { cookie: string };

export async function createSessionDoctor(options: Parameters<typeof createDoctor>[0] = {}): Promise<SessionDoctor> {
	const doctor = await createDoctor(options);
	return { ...doctor, cookie: await loginAs(doctor) };
}

/** Instante alineado a la media hora más cercano por debajo. */
export function halfHour(ms: number): number {
	return Math.floor(ms / HALF_HOUR) * HALF_HOUR;
}

let offset = 0;

/** Cita en un instante dado. Si el bloque del médico ya está usado, prueba la media hora siguiente. */
export async function appointmentAt(
	doctor: TestDoctor,
	studentId: string,
	startsAt: number,
	options: AppointmentOptions & { arrivedAt?: number } = {},
): Promise<{ id: string; startsAt: number }> {
	for (;;) {
		try {
			const blockId = await insertBlock(doctor, startsAt);
			const id = await insertAppointment(studentId, blockId, options);
			if (options.arrivedAt !== undefined) await markArrived(id, options.arrivedAt);
			return { id, startsAt };
		} catch (error) {
			if (++offset > 200 || !String(error).includes("UNIQUE")) throw error;
			startsAt += HALF_HOUR;
		}
	}
}

export async function markArrived(appointmentId: string, at = Date.now()): Promise<void> {
	await env.DB.prepare("UPDATE cita SET arrived_at = ? WHERE id = ?").bind(at, appointmentId).run();
}

/** Estudiante, médico y cita de ahora con llegada registrada. */
export async function waitingPatient(doctor?: SessionDoctor) {
	const owner = doctor ?? (await createSessionDoctor());
	const student = await createStudent();
	const appointment = await appointmentAt(owner, student.id, halfHour(Date.now()), { arrivedAt: Date.now() });
	return { doctor: owner, student, appointment };
}

export async function insertMedication(
	options: { name?: string; stock?: number; minStock?: number; expiresAt?: number } = {},
): Promise<string> {
	const id = `med-${crypto.randomUUID()}`;
	const stock = options.stock ?? 50;
	// Las columnas antiguas quedan vacías: las existencias están en los lotes (feature 004).
	await env.DB.prepare(
		"INSERT INTO medicamento (id, code, name, presentation, stock, min_stock, lot, expires_at) VALUES (?, ?, ?, 'Tableta 500 mg', 0, ?, '', 0)",
	)
		.bind(id, id, options.name ?? "Medicamento ficticio", options.minStock ?? 10)
		.run();
	if (stock > 0) {
		await env.DB.prepare("INSERT INTO lote_medicamento (id, medicamento_id, number, quantity, expires_at, created_at) VALUES (?, ?, 'L-1', ?, ?, 0)")
			.bind(`lot-${id}`, id, stock, options.expiresAt ?? Date.now() + 365 * 86_400_000)
			.run();
	}
	return id;
}

/** Consulta guardada directamente por SQL (para lecturas y permisos). */
export async function insertConsultation(
	appointmentId: string,
	options: { registeredAt?: number } = {},
): Promise<string> {
	const id = crypto.randomUUID();
	await env.DB.batch([
		env.DB.prepare(
			`INSERT INTO consulta (id, cita_id, estudiante_id, medico_id, appointment_starts_at, registered_at, late_record, symptoms, observations)
			 SELECT ?1, id, estudiante_id, medico_id, starts_at, ?2, 0, 'Síntoma ficticio', 'Observación ficticia' FROM cita WHERE id = ?3`,
		).bind(id, options.registeredAt ?? Date.now(), appointmentId),
		env.DB.prepare("UPDATE cita SET status = 'attended', updated_at = ? WHERE id = ?").bind(Date.now(), appointmentId),
	]);
	return id;
}

export interface AuditRow {
	action: string;
	actor_id: string;
	estudiante_id: string | null;
	resource_type: string;
	resource_id: string | null;
	field: string | null;
	old_value: string | null;
	new_value: string | null;
}

export async function auditRows(actorId: string): Promise<AuditRow[]> {
	const { results } = await env.DB.prepare("SELECT * FROM auditoria_clinica WHERE actor_id = ? ORDER BY occurred_at, rowid")
		.bind(actorId)
		.all<AuditRow>();
	return results;
}
