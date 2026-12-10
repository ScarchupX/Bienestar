/** Penalidades (RN03, RN04; FR-002 a FR-005). */
import type { PenaltyInfo } from "@shared/appointments";
import { DAY_MS } from "@shared/datetime";
import {
	PENALTY_DAYS,
	PENALTY_REASON,
	penaltyEnd,
	type AdminPenalty,
	type AdminPenaltyList,
	type PenaltyStatus,
} from "@shared/penalties";
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { runStatements } from "./db-utils";
import { PAGE_SIZE, pageMeta } from "./users";

/** Condición de penalidad vigente: activa desde `starts_at` y ya no en `ends_at`. */
export function activePenaltyWhere(studentId: string, now: number): SQL {
	return sql`SELECT 1 FROM penalidad p WHERE p.estudiante_id = ${studentId} AND p.status = 'active'
		AND p.starts_at <= ${now} AND p.ends_at > ${now}`;
}

/** Fin de la última penalidad activa que aún no termina: las encadenadas empiezan donde acaba la anterior. */
function chainEnd(studentId: SQL | string, now: number): SQL {
	return sql`(SELECT MAX(q.ends_at) FROM penalidad q WHERE q.estudiante_id = ${studentId} AND q.status = 'active' AND q.ends_at > ${now})`;
}

// shortcut: si se revoca una penalidad intermedia de una cadena se muestra el fin de la última aunque
// quede un hueco; calcular el tramo continuo si llega a darse (exige 6 faltas en un ciclo).
export async function getActivePenalty(db: Db, studentId: string, now: number): Promise<PenaltyInfo | null> {
	const [row] = await db.all<PenaltyInfo>(sql`
		SELECT reason, ${chainEnd(studentId, now)} AS endsAt FROM penalidad
		WHERE estudiante_id = ${studentId} AND status = 'active' AND starts_at <= ${now} AND ends_at > ${now}
		ORDER BY starts_at LIMIT 1`);
	return row ?? null;
}

/**
 * Sanciona las 2 faltas computables más antiguas de un mismo ciclo, si las hay. Va en el batch del
 * hecho que las vuelve computables: lee y escribe en la misma transacción (research R3).
 */
export function penaltyStatements(studentId: SQL | string, now: number): SQL[] {
	const id = crypto.randomUUID();
	return [
		sql`INSERT INTO penalidad (id, estudiante_id, reason, status, days, starts_at, ends_at, created_at, first_cita_id, second_cita_id)
			SELECT ${id}, p.studentId, ${PENALTY_REASON}, 'active', ${PENALTY_DAYS}, COALESCE(p.chain, ${now}),
				COALESCE(p.chain + ${PENALTY_DAYS * DAY_MS}, ${penaltyEnd(now)}), ${now}, p.firstId, p.secondId
			FROM (
				SELECT a.estudiante_id AS studentId, a.cita_id AS firstId, b.cita_id AS secondId,
					${chainEnd(sql`a.estudiante_id`, now)} AS chain
				FROM inasistencia a
				JOIN cita ca ON ca.id = a.cita_id
				JOIN inasistencia b ON b.estudiante_id = a.estudiante_id AND b.cycle = a.cycle
					AND b.state = 'countable' AND b.penalidad_id IS NULL
				JOIN cita cb ON cb.id = b.cita_id
				WHERE a.estudiante_id = ${studentId} AND a.state = 'countable' AND a.penalidad_id IS NULL
					AND (ca.starts_at < cb.starts_at OR (ca.starts_at = cb.starts_at AND ca.id < cb.id))
				ORDER BY ca.starts_at, ca.id, cb.starts_at, cb.id LIMIT 1
			) p`,
		sql`UPDATE inasistencia SET penalidad_id = ${id}
			WHERE cita_id IN (SELECT first_cita_id FROM penalidad WHERE id = ${id}
				UNION ALL SELECT second_cita_id FROM penalidad WHERE id = ${id})`,
	];
}

/** Tarea diaria: las activas ya vencidas pasan a Cumplida (FR-004, FR-008). */
export async function completePenalties(db: Db, now: number): Promise<void> {
	await db.run(sql`UPDATE penalidad SET status = 'completed', completed_at = ${now} WHERE status = 'active' AND ends_at <= ${now}`);
}

/** Estado que se muestra: una activa ya vencida es Cumplida aunque la tarea diaria no haya corrido. */
export function effectiveStatus(now: number): SQL {
	return sql`CASE WHEN p.status = 'active' AND p.ends_at <= ${now} THEN 'completed' ELSE p.status END`;
}

interface PenaltyRow extends Omit<AdminPenalty, "student" | "appointments" | "revocation"> {
	studentName: string;
	studentCode: string;
	firstCode: string | null;
	firstSpecialty: string;
	firstStartsAt: number;
	secondCode: string | null;
	secondSpecialty: string;
	secondStartsAt: number;
	revokedAt: number | null;
	revokedBy: string;
	revokeReason: string;
}

function toAdminPenalty({ studentName, studentCode, ...row }: PenaltyRow): AdminPenalty {
	const appointments = [
		{ code: row.firstCode, specialty: row.firstSpecialty, startsAt: row.firstStartsAt },
		{ code: row.secondCode, specialty: row.secondSpecialty, startsAt: row.secondStartsAt },
	].filter((item): item is AdminPenalty["appointments"][number] => item.code !== null);
	return {
		id: row.id,
		student: { fullName: studentName, studentCode },
		appointments,
		reason: row.reason,
		days: row.days,
		startsAt: row.startsAt,
		endsAt: row.endsAt,
		status: row.status,
		revocation: row.revokedAt === null ? null : { at: row.revokedAt, by: row.revokedBy, reason: row.revokeReason },
	};
}

async function findPenalties(db: Db, now: number, condition: SQL, page: number): Promise<AdminPenalty[]> {
	const rows = await db.all<PenaltyRow>(sql`
		SELECT p.id AS id, u.first_names || ' ' || u.last_names AS studentName, e.student_code AS studentCode,
			p.reason AS reason, p.days AS days, p.starts_at AS startsAt, p.ends_at AS endsAt, ${effectiveStatus(now)} AS status,
			c1.code AS firstCode, s1.name AS firstSpecialty, c1.starts_at AS firstStartsAt,
			c2.code AS secondCode, s2.name AS secondSpecialty, c2.starts_at AS secondStartsAt,
			p.revoked_at AS revokedAt, r.first_names || ' ' || r.last_names AS revokedBy, p.revoke_reason AS revokeReason
		FROM penalidad p
		JOIN estudiante e ON e.usuario_id = p.estudiante_id
		JOIN usuario u ON u.id = p.estudiante_id
		LEFT JOIN usuario r ON r.id = p.revoked_by
		LEFT JOIN cita c1 ON c1.id = p.first_cita_id
		LEFT JOIN especialidad s1 ON s1.id = c1.especialidad_id
		LEFT JOIN cita c2 ON c2.id = p.second_cita_id
		LEFT JOIN especialidad s2 ON s2.id = c2.especialidad_id
		WHERE ${condition}
		ORDER BY p.created_at DESC, p.starts_at DESC, p.id
		LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`);
	return rows.map(toAdminPenalty);
}

export async function listPenalties(
	db: Db,
	{ status, page, now }: { status?: PenaltyStatus; page: number; now: number },
): Promise<AdminPenaltyList> {
	const rows = await db.all<{ status: PenaltyStatus; total: number }>(sql`
		SELECT ${effectiveStatus(now)} AS status, COUNT(*) AS total FROM penalidad p GROUP BY 1`);
	const counts = { total: 0, active: 0, completed: 0, revoked: 0 };
	for (const row of rows) {
		counts[row.status] = row.total;
		counts.total += row.total;
	}
	const condition = status ? sql`${effectiveStatus(now)} = ${status}` : sql`1 = 1`;
	return {
		counts,
		items: await findPenalties(db, now, condition, page),
		meta: pageMeta(page, status ? counts[status] : counts.total),
	};
}

/** Revoca una penalidad vigente y perdona sus faltas (FR-007). El motivo solo lo ve el administrador. */
export async function revokePenalty(
	db: Db,
	{ id, adminId, reason, now }: { id: string; adminId: string; reason: string; now: number },
): Promise<AdminPenalty> {
	const [update] = await runStatements(db, [
		sql`UPDATE penalidad SET status = 'revoked', revoked_at = ${now}, revoked_by = ${adminId}, revoke_reason = ${reason}
			WHERE id = ${id} AND status = 'active' AND ends_at > ${now}`,
		sql`UPDATE inasistencia SET state = 'forgiven', resolved_at = ${now}, resolved_by = ${adminId}, note = ${reason}
			WHERE penalidad_id = ${id} AND state = 'countable'
				AND EXISTS (SELECT 1 FROM penalidad WHERE id = ${id} AND revoked_at = ${now} AND revoked_by = ${adminId})`,
	]);
	const [penalty] = await findPenalties(db, now, sql`p.id = ${id}`, 1);
	if (!penalty) throw new AppError("NOT_FOUND");
	if (!update?.meta.changes) throw new AppError("PENALTY_NOT_ACTIVE");
	return penalty;
}
