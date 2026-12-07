/** Cierres y reapertura de bloques (CU-15; FR-007, FR-012). */
import { limaToUtc, timeToMinute } from "@shared/datetime";
import type { Closure } from "@shared/schedules";
import type { ClosureInput } from "@shared/schemas/schedules";
import { sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { runWithAffected } from "./affected";
import { buildEventStatement } from "./audit";
import { runStatements } from "./db-utils";

export async function listClosures(db: Db, now: number): Promise<Closure[]> {
	return db.all<Closure>(sql`
		SELECT x.id AS id, x.medico_id AS doctorId, u.first_names || ' ' || u.last_names AS doctorName,
			x.starts_at AS startsAt, x.ends_at AS endsAt, x.reason AS reason
		FROM cierre_horario x LEFT JOIN usuario u ON u.id = x.medico_id
		WHERE x.reopened_at IS NULL AND x.ends_at > ${now}
		ORDER BY x.starts_at, x.created_at`);
}

export async function createClosure(db: Db, { input, actorId, now }: { input: ClosureInput; actorId: string; now: number }) {
	const startsAt = limaToUtc(input.date, input.from ? timeToMinute(input.from) : 0);
	const endsAt = limaToUtc(input.date, input.to ? timeToMinute(input.to) : 1440);
	const doctorId = input.doctorId ?? null;
	const fields: Record<string, string> = {};
	if (endsAt <= now) fields.date = "Solo se pueden cerrar horarios que aún no pasan.";
	if (doctorId && (await db.all(sql`SELECT 1 FROM medico WHERE usuario_id = ${doctorId}`)).length === 0) {
		fields.doctorId = "Selecciona un médico de la lista.";
	}
	if (Object.keys(fields).length > 0) throw new AppError("VALIDATION_ERROR", { fields });

	const id = crypto.randomUUID();
	const inRange = sql`starts_at >= ${startsAt} AND starts_at < ${endsAt} AND starts_at > ${now} AND retired_at IS NULL
		AND (${doctorId} IS NULL OR medico_id = ${doctorId})`;
	await runWithAffected(db, {
		condition: sql`c.bloque_id IN (SELECT id FROM bloque_horario WHERE ${inRange})`,
		confirmedAppointmentIds: input.confirmedAppointmentIds,
		reason: input.affectedReason ?? input.reason,
		actorId,
		now,
		statements: [
			sql`
				INSERT INTO cierre_horario (id, medico_id, starts_at, ends_at, reason, created_at, created_by)
				VALUES (${id}, ${doctorId}, ${startsAt}, ${endsAt}, ${input.reason}, ${now}, ${actorId})`,
			sql`UPDATE bloque_horario SET status = 'closed', cierre_id = ${id} WHERE status = 'open' AND ${inRange}`,
			buildEventStatement(db, "CLOSURE_CREATED", {
				target: doctorId ?? undefined,
				actor: actorId,
				detail: { closureId: id, reason: input.reason },
				at: now,
			}),
		],
	});
	return { id };
}

/** Reabre los bloques no iniciados; los que cubre otro cierre vigente pasan a depender de él. */
export async function reopenClosure(db: Db, { id, actorId, now }: { id: string; actorId: string; now: number }): Promise<void> {
	const [closure] = await db.all<{ doctorId: string | null }>(
		sql`SELECT medico_id AS doctorId FROM cierre_horario WHERE id = ${id} AND reopened_at IS NULL`,
	);
	if (!closure) throw new AppError("NOT_FOUND");
	const other = sql`(SELECT x.id FROM cierre_horario x
		WHERE x.id <> ${id} AND x.reopened_at IS NULL AND (x.medico_id IS NULL OR x.medico_id = bloque_horario.medico_id)
			AND x.starts_at <= bloque_horario.starts_at AND bloque_horario.starts_at < x.ends_at
		LIMIT 1)`;
	await runStatements(db, [
		sql`UPDATE cierre_horario SET reopened_at = ${now} WHERE id = ${id}`,
		sql`
			UPDATE bloque_horario SET cierre_id = ${other}, status = CASE WHEN ${other} IS NULL THEN 'open' ELSE 'closed' END
			WHERE cierre_id = ${id} AND starts_at > ${now}`,
		buildEventStatement(db, "CLOSURE_REOPENED", {
			target: closure.doctorId ?? undefined,
			actor: actorId,
			detail: { closureId: id },
			at: now,
		}),
	]);
}

export async function reopenBlock(db: Db, { id, actorId, now }: { id: string; actorId: string; now: number }): Promise<void> {
	const [block] = await db.all<{ doctorId: string; status: string; startsAt: number; retiredAt: number | null }>(sql`
		SELECT medico_id AS doctorId, status, starts_at AS startsAt, retired_at AS retiredAt FROM bloque_horario WHERE id = ${id}`);
	if (!block) throw new AppError("NOT_FOUND");
	if (block.status !== "closed" || block.startsAt <= now || block.retiredAt !== null) throw new AppError("SLOT_UNAVAILABLE");
	await runStatements(db, [
		sql`UPDATE bloque_horario SET status = 'open', cierre_id = NULL WHERE id = ${id}`,
		buildEventStatement(db, "CLOSURE_REOPENED", { target: block.doctorId, actor: actorId, detail: { blockId: id }, at: now }),
	]);
}
