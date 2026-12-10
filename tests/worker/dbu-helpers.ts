/** Utilidades de las pruebas de la feature 004. Datos ficticios. */
import { env } from "cloudflare:workers";
import { utcToLimaParts } from "@shared/datetime";
import { insertConsultation } from "./clinical-helpers";

const DAY = 86_400_000;

/** Corte de FR-001. Las pruebas con citas pasadas lo ponen en 0 para que generen falta. */
export async function setAbsenceControlStart(at = 0): Promise<void> {
	await env.DB.prepare("UPDATE control_inasistencia SET enabled_at = ? WHERE id = 1").bind(at).run();
}

export interface AbsenceOptions {
	origin?: "doctor" | "system";
	state?: "pending" | "countable" | "justified" | "forgiven" | "undone";
	cycle?: string;
	penaltyId?: string;
}

/** Falta de una cita existente: la cita queda en Inasistencia. */
export async function insertAbsence(appointmentId: string, options: AbsenceOptions = {}): Promise<void> {
	const cita = await env.DB.prepare("SELECT starts_at FROM cita WHERE id = ?").bind(appointmentId).first<{ starts_at: number }>();
	const { year, month } = utcToLimaParts(cita!.starts_at);
	await env.DB.batch([
		env.DB.prepare("UPDATE cita SET status = 'no_show', no_show_at = ? WHERE id = ?").bind(Date.now(), appointmentId),
		env.DB.prepare(
			`INSERT INTO inasistencia (cita_id, estudiante_id, cycle, origin, state, penalidad_id, marked_at)
			 SELECT id, estudiante_id, ?2, ?3, ?4, ?5, ?6 FROM cita WHERE id = ?1`,
		).bind(
			appointmentId,
			options.cycle ?? `${year}-${month <= 7 ? 1 : 2}`,
			options.origin ?? "doctor",
			options.state ?? "countable",
			options.penaltyId ?? null,
			Date.now(),
		),
	]);
}

export async function insertLot(
	medicationId: string,
	options: { number?: string; quantity?: number; expiresAt?: number } = {},
): Promise<string> {
	const id = `lot-${crypto.randomUUID()}`;
	await env.DB.prepare(
		"INSERT INTO lote_medicamento (id, medicamento_id, number, quantity, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)",
	)
		.bind(id, medicationId, options.number ?? id, options.quantity ?? 20, options.expiresAt ?? Date.now() + 365 * DAY, Date.now())
		.run();
	return id;
}

export interface TestPrescription {
	id: string;
	code: string;
}

let prescriptionCounter = 0;

/** Receta vigente sobre una consulta guardada de esa cita. */
export async function insertPrescription(
	appointmentId: string,
	items: { medicationId: string; quantity: number }[],
): Promise<TestPrescription> {
	const consultationId = await insertConsultation(appointmentId);
	const id = crypto.randomUUID();
	prescriptionCounter += 1;
	const code = `R-1999-${String(prescriptionCounter).padStart(5, "0")}`;
	await env.DB.batch([
		env.DB.prepare(
			`INSERT INTO receta (id, code, consulta_id, estudiante_id, medico_id, kind, issued_at)
			 SELECT ?1, ?2, id, estudiante_id, medico_id, 'primary', ?3 FROM consulta WHERE id = ?4`,
		).bind(id, code, Date.now(), consultationId),
		...items.map((item, index) =>
			env.DB.prepare(
				`INSERT INTO detalle_receta (receta_id, position, medicamento_id, medication_name, presentation, dose, frequency, duration, quantity)
				 VALUES (?, ?, ?, 'Medicamento ficticio', 'Tableta 500 mg', '1', 'cada 8 h', '3 días', ?)`,
			).bind(id, index + 1, item.medicationId, item.quantity),
		),
	]);
	return { id, code };
}

export interface NotificationRow {
	id: string;
	type: string;
	data: string;
	read_at: number | null;
	status: string | null;
	error: string | null;
}

export async function notificationsOf(userId: string): Promise<NotificationRow[]> {
	const { results } = await env.DB.prepare(
		`SELECT n.id, n.type, n.data, n.read_at, s.status, s.error
		 FROM notificacion n LEFT JOIN notificacion_salida s ON s.notificacion_id = n.id
		 WHERE n.usuario_id = ? ORDER BY n.created_at, n.rowid`,
	)
		.bind(userId)
		.all<NotificationRow>();
	return results;
}

export interface MovementRow {
	type: string;
	quantity: number;
	balance: number;
	reason: string | null;
	actor_id: string | null;
	lote_id: string;
	item_position: number | null;
}

export async function movementsOf(medicationId: string): Promise<MovementRow[]> {
	const { results } = await env.DB.prepare("SELECT * FROM movimiento_inventario WHERE medicamento_id = ? ORDER BY created_at, rowid")
		.bind(medicationId)
		.all<MovementRow>();
	return results;
}
