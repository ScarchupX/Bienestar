/** Lectura de penalidades (RN03, RN04). Su gestión se construye en la feature 004. */
import type { PenaltyInfo } from "@shared/appointments";
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";

/** Condición de penalidad vigente: activa desde `starts_at` y ya no en `ends_at`. */
export function activePenaltyWhere(studentId: string, now: number): SQL {
	return sql`SELECT 1 FROM penalidad p WHERE p.estudiante_id = ${studentId} AND p.status = 'active'
		AND p.starts_at <= ${now} AND p.ends_at > ${now}`;
}

export async function getActivePenalty(db: Db, studentId: string, now: number): Promise<PenaltyInfo | null> {
	const [row] = await db.all<PenaltyInfo>(sql`
		SELECT reason, ends_at AS endsAt FROM penalidad
		WHERE estudiante_id = ${studentId} AND status = 'active' AND starts_at <= ${now} AND ends_at > ${now}
		ORDER BY ends_at DESC LIMIT 1`);
	return row ?? null;
}
