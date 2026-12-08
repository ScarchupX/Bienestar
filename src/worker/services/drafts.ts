/** Ficha de atención y borrador (CU-12; FR-008, FR-016; research R9). */
import { limaDateOf, RECORD_DAYS, type AttentionForm, type ConsultationDraft } from "@shared/clinical";
import { addLimaDays, limaToUtc } from "@shared/datetime";
import { initialsOf } from "@shared/roles";
import { sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { denyAppointment } from "./clinical-access";

export interface AttentionRow {
	appointmentCode: string;
	status: string;
	startsAt: number;
	arrivedAt: number | null;
	arrivalLate: number;
	bookingReason: string | null;
	studentId: string;
	firstNames: string;
	lastNames: string;
	studentCode: string;
	school: string;
	recordNumber: string;
	hasConsultation: number;
	doctorStatus: string;
}

/** Cita propia del médico; ajena o inexistente queda auditada y responde 404 (research R3). */
export async function findOwnAttention(db: Db, doctorId: string, appointmentId: string, now: number): Promise<AttentionRow> {
	const [found] = await db.all<AttentionRow>(sql`
		SELECT c.code AS appointmentCode, c.status AS status, c.starts_at AS startsAt, c.arrived_at AS arrivedAt,
			c.arrival_late AS arrivalLate, c.reason AS bookingReason, c.estudiante_id AS studentId,
			u.first_names AS firstNames, u.last_names AS lastNames, e.student_code AS studentCode,
			p.name AS school, h.number AS recordNumber,
			EXISTS (SELECT 1 FROM consulta k WHERE k.cita_id = c.id) AS hasConsultation,
			(SELECT status FROM usuario WHERE id = c.medico_id) AS doctorStatus
		FROM cita c
		JOIN estudiante e ON e.usuario_id = c.estudiante_id
		JOIN usuario u ON u.id = c.estudiante_id
		JOIN escuela_profesional p ON p.id = e.escuela_profesional_id
		JOIN historial_clinico h ON h.estudiante_id = c.estudiante_id
		WHERE c.id = ${appointmentId} AND c.medico_id = ${doctorId}`);
	return found ?? denyAppointment(db, doctorId, appointmentId, now);
}

export function assertCanAttend(appointment: AttentionRow): void {
	if (appointment.hasConsultation) throw new AppError("CONSULTATION_ALREADY_SAVED");
	if (appointment.status !== "scheduled" || appointment.arrivedAt === null || appointment.doctorStatus !== "active") {
		throw new AppError("ATTENTION_NOT_ALLOWED");
	}
}

export async function findDraft(db: Db, appointmentId: string) {
	const [draft] = await db.all<{ content: string; version: number; editorId: string; updatedAt: number }>(sql`
		SELECT content, version, editor_id AS editorId, updated_at AS updatedAt FROM borrador_consulta WHERE cita_id = ${appointmentId}`);
	return draft;
}

export async function getAttentionForm(db: Db, doctorId: string, appointmentId: string, now: number): Promise<AttentionForm> {
	const appointment = await findOwnAttention(db, doctorId, appointmentId, now);
	assertCanAttend(appointment);
	const draft = await findDraft(db, appointmentId);
	return {
		appointmentId,
		appointmentCode: appointment.appointmentCode,
		startsAt: appointment.startsAt,
		arrivedAt: appointment.arrivedAt!,
		lateRecord: appointment.arrivalLate === 1,
		bookingReason: appointment.bookingReason,
		student: {
			id: appointment.studentId,
			fullName: `${appointment.firstNames} ${appointment.lastNames}`,
			initials: initialsOf(appointment.firstNames, appointment.lastNames),
			studentCode: appointment.studentCode,
			school: appointment.school,
			recordNumber: appointment.recordNumber,
		},
		draft: draft
			? { content: JSON.parse(draft.content) as ConsultationDraft, version: draft.version, updatedAt: draft.updatedAt }
			: null,
	};
}

export async function saveDraft(
	db: Db,
	{
		doctorId,
		appointmentId,
		content,
		version,
		editorId,
		now,
	}: { doctorId: string; appointmentId: string; content: ConsultationDraft; version: number; editorId: string; now: number },
): Promise<{ version: number; updatedAt: number }> {
	assertCanAttend(await findOwnAttention(db, doctorId, appointmentId, now));
	const [saved] = await db.all<{ version: number }>(sql`
		INSERT INTO borrador_consulta (cita_id, medico_id, content, version, editor_id, updated_at)
		SELECT id, medico_id, ${JSON.stringify(content)}, 1, ${editorId}, ${now} FROM cita
		WHERE id = ${appointmentId} AND medico_id = ${doctorId} AND status = 'scheduled' AND arrived_at IS NOT NULL
		ON CONFLICT (cita_id) DO UPDATE SET content = excluded.content, version = borrador_consulta.version + 1,
			editor_id = excluded.editor_id, updated_at = excluded.updated_at
		WHERE borrador_consulta.version = ${version} OR borrador_consulta.editor_id = excluded.editor_id
		RETURNING version`);
	if (!saved) throw new AppError("DRAFT_STALE");
	return { version: saved.version, updatedAt: now };
}

/** Cron: borradores de citas sin llegada cuyo plazo de registro tardío ya venció (FR-016). */
export async function deleteExpiredDrafts(db: Db, now: number): Promise<void> {
	const windowStart = limaToUtc(addLimaDays(limaDateOf(now), -RECORD_DAYS));
	await db.run(sql`DELETE FROM borrador_consulta
		WHERE cita_id IN (SELECT id FROM cita WHERE arrived_at IS NULL AND starts_at < ${windowStart})`);
}
