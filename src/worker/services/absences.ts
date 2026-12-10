/** Inasistencias sujetas a control (FR-001, FR-005; RN06, RN09). */
import { limaDateOf, RECORD_DAYS } from "@shared/clinical";
import { addLimaDays, limaToUtc } from "@shared/datetime";
import { cycleOf, UNDO_REVOKE_REASON, type AdminAbsence, type AdminAbsenceList } from "@shared/penalties";
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { runStatements } from "./db-utils";
import { penaltyStatements } from "./penalties";
import { PAGE_SIZE, pageMeta } from "./users";

/** Inicio más antiguo que el médico todavía puede registrar: lo anterior ya venció (feature 003). */
export function recordWindowStart(now: number): number {
	return limaToUtc(addLimaDays(limaDateOf(now), -RECORD_DAYS));
}

/** Citas posteriores a la instalación: las únicas que generan falta (FR-001). */
const CONTROLLED = sql`c.starts_at >= (SELECT enabled_at FROM control_inasistencia WHERE id = 1)`;

/** Ciclo de la cita en Lima (UTC-5 todo el año); el equivalente en TypeScript es `cycleOf`. */
const LIMA_SECONDS = sql`c.starts_at / 1000 - 18000`;
const CYCLE = sql`strftime('%Y', ${LIMA_SECONDS}, 'unixepoch')
	|| CASE WHEN CAST(strftime('%m', ${LIMA_SECONDS}, 'unixepoch') AS INTEGER) <= 7 THEN '-1' ELSE '-2' END`;

/** Crea la falta de las citas que cumplen `where`; recupera una anulada y respeta las resueltas. */
function insertAbsences(origin: "doctor" | "system", where: SQL, now: number): SQL {
	return sql`INSERT INTO inasistencia (cita_id, estudiante_id, cycle, origin, state, marked_at)
		SELECT c.id, c.estudiante_id, ${CYCLE}, ${origin}, ${origin === "doctor" ? "countable" : "pending"}, ${now}
		FROM cita c WHERE ${CONTROLLED} AND ${where}
		ON CONFLICT(cita_id) DO UPDATE SET origin = excluded.origin, state = excluded.state, marked_at = excluded.marked_at
			WHERE inasistencia.state = 'undone'`;
}

/** Sentencias tras la marca del médico, en el mismo batch que cambia la cita. */
export function doctorMarkStatements(appointmentId: string, doctorId: string, now: number): SQL[] {
	const marked = sql`c.id = ${appointmentId} AND c.medico_id = ${doctorId} AND c.status = 'no_show' AND c.no_show_at = ${now}`;
	return [
		insertAbsences("doctor", marked, now),
		...penaltyStatements(sql`(SELECT estudiante_id FROM cita WHERE id = ${appointmentId} AND medico_id = ${doctorId})`, now),
	];
}

/** Sentencias tras deshacer la marca: revoca la penalidad vigente y libera sus dos faltas (FR-005). */
export function doctorUndoStatements(appointmentId: string, doctorId: string, now: number): SQL[] {
	// La falta computable de una cita que acaba de volver a Programada.
	const undone = sql`SELECT i.penalidad_id FROM inasistencia i JOIN cita c ON c.id = i.cita_id
		WHERE i.cita_id = ${appointmentId} AND i.state = 'countable' AND c.medico_id = ${doctorId} AND c.status = 'scheduled'`;
	return [
		sql`UPDATE penalidad SET status = 'revoked', revoked_at = ${now}, revoked_by = ${doctorId}, revoke_reason = ${UNDO_REVOKE_REASON}
			WHERE id = (${undone}) AND status = 'active' AND ends_at > ${now}`,
		sql`UPDATE inasistencia SET penalidad_id = NULL
			WHERE penalidad_id IN (SELECT id FROM penalidad WHERE status = 'revoked' AND revoked_at = ${now}
				AND (first_cita_id = ${appointmentId} OR second_cita_id = ${appointmentId}))`,
		sql`UPDATE inasistencia SET state = 'undone' WHERE cita_id = ${appointmentId} AND state = 'countable'
			AND EXISTS (SELECT 1 FROM cita WHERE id = ${appointmentId} AND medico_id = ${doctorId} AND status = 'scheduled')`,
		...penaltyStatements(sql`(SELECT estudiante_id FROM cita WHERE id = ${appointmentId} AND medico_id = ${doctorId})`, now),
	];
}

/** Tarea programada: marca como Sistema las citas sin llegada ni consulta con el plazo vencido (FR-001). */
export async function markOverdueAbsences(db: Db, now: number): Promise<void> {
	const overdue = sql`c.status = 'scheduled' AND c.arrived_at IS NULL AND c.starts_at < ${recordWindowStart(now)}
		AND NOT EXISTS (SELECT 1 FROM consulta k WHERE k.cita_id = c.id)`;
	await runStatements(db, [
		insertAbsences("system", overdue, now),
		sql`UPDATE cita AS c SET status = 'no_show', no_show_at = ${now}, version = version + 1, updated_at = ${now}
			WHERE ${CONTROLLED} AND ${overdue}`,
	]);
}

interface AbsenceRow extends Omit<AdminAbsence, "student"> {
	studentName: string;
	studentCode: string;
}

/** Las que aún pueden sancionar: pendientes, computables del ciclo y antiguas con otra pendiente (FR-001a). */
export async function listAbsences(db: Db, { page, now }: { page: number; now: number }): Promise<AdminAbsenceList> {
	const open = sql`i.penalidad_id IS NULL AND (i.state = 'pending' OR (i.state = 'countable' AND (i.cycle = ${cycleOf(now)}
		OR EXISTS (SELECT 1 FROM inasistencia o WHERE o.estudiante_id = i.estudiante_id AND o.cycle = i.cycle
			AND o.state = 'pending' AND o.penalidad_id IS NULL))))`;
	const [count] = await db.all<{ total: number }>(sql`SELECT COUNT(*) AS total FROM inasistencia i WHERE ${open}`);
	const rows = await db.all<AbsenceRow>(sql`
		SELECT i.cita_id AS appointmentId, c.code AS code, u.first_names || ' ' || u.last_names AS studentName,
			e.student_code AS studentCode, s.name AS specialty, d.first_names || ' ' || d.last_names AS doctor,
			c.starts_at AS startsAt, i.state AS state
		FROM inasistencia i
		JOIN cita c ON c.id = i.cita_id
		JOIN estudiante e ON e.usuario_id = i.estudiante_id
		JOIN usuario u ON u.id = i.estudiante_id
		JOIN usuario d ON d.id = c.medico_id
		JOIN especialidad s ON s.id = c.especialidad_id
		WHERE ${open}
		ORDER BY c.starts_at DESC, i.cita_id
		LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`);
	return {
		items: rows.map(({ studentName, studentCode, ...row }) => ({ ...row, student: { fullName: studentName, studentCode } })),
		meta: pageMeta(page, count?.total ?? 0),
	};
}

/** 404 si no hay falta; 409 si ya no admite la operación. */
async function rejectResolved(db: Db, appointmentId: string): Promise<never> {
	const [found] = await db.all(sql`SELECT 1 AS n FROM inasistencia WHERE cita_id = ${appointmentId}`);
	throw new AppError(found ? "ABSENCE_ALREADY_RESOLVED" : "NOT_FOUND");
}

interface Resolution {
	appointmentId: string;
	adminId: string;
	now: number;
}

/** Confirma una falta del Sistema: pasa a computable y puede sancionar en la misma operación. */
export async function confirmAbsence(db: Db, { appointmentId, adminId, now }: Resolution): Promise<{ penaltyCreated: boolean }> {
	const [update] = await runStatements(db, [
		sql`UPDATE inasistencia SET state = 'countable', confirmed_at = ${now}, confirmed_by = ${adminId}
			WHERE cita_id = ${appointmentId} AND state = 'pending' AND penalidad_id IS NULL`,
		...penaltyStatements(sql`(SELECT estudiante_id FROM inasistencia WHERE cita_id = ${appointmentId})`, now),
	]);
	if (!update?.meta.changes) return rejectResolved(db, appointmentId);
	const [row] = await db.all<{ penaltyId: string | null }>(
		sql`SELECT penalidad_id AS penaltyId FROM inasistencia WHERE cita_id = ${appointmentId}`,
	);
	return { penaltyCreated: Boolean(row?.penaltyId) };
}

/** La cita sigue como Inasistencia, pero nunca cuenta. */
export async function justifyAbsence(db: Db, { appointmentId, adminId, reason, now }: Resolution & { reason: string }): Promise<void> {
	const result = await db.run(sql`
		UPDATE inasistencia SET state = 'justified', resolved_at = ${now}, resolved_by = ${adminId}, note = ${reason}
		WHERE cita_id = ${appointmentId} AND state IN ('pending','countable') AND penalidad_id IS NULL`);
	if (!result.meta.changes) await rejectResolved(db, appointmentId);
}
