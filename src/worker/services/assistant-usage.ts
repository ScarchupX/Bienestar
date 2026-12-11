/** Límite diario del asistente por estudiante (feature 005: FR-022, research R3). */
import { DAILY_QUESTIONS } from "@shared/assistant";
import { limaDateOf } from "@shared/clinical";
import { sql } from "drizzle-orm";
import type { Db } from "../db/client";

/** Cuenta una pregunta y devuelve las que quedan; `null` si ya no hay. Una sola sentencia: sin carreras. */
export async function takeQuestion(db: Db, userId: string, now: number): Promise<number | null> {
	const [row] = await db.all<{ questions: number }>(sql`
		INSERT INTO uso_asistente (usuario_id, day, questions) VALUES (${userId}, ${limaDateOf(now)}, 1)
		ON CONFLICT (usuario_id, day) DO UPDATE SET questions = questions + 1 WHERE questions < ${DAILY_QUESTIONS}
		RETURNING questions`);
	return row ? DAILY_QUESTIONS - row.questions : null;
}

/** Devuelve una pregunta que no tuvo respuesta. `now` es el mismo con el que se contó. */
export async function refundQuestion(db: Db, userId: string, now: number): Promise<void> {
	await db.run(sql`
		UPDATE uso_asistente SET questions = questions - 1
		WHERE usuario_id = ${userId} AND day = ${limaDateOf(now)} AND questions > 0`);
}
