/**
 * Tareas programadas (research R1, feature 004). La diaria (00:00 de Lima) cumple penalidades, extiende
 * la ventana de 4 semanas y borra borradores vencidos; la de cada 15 minutos marca las inasistencias,
 * crea los recordatorios y envía la cola de correo.
 */
import { generateSlots, publicationEnd, type SlotTemplate } from "@shared/slots";
import { sql } from "drizzle-orm";
import { getDb, type Db } from "./db/client";
import type { Bindings } from "./env";
import { logError } from "./lib/safe-log";
import { markOverdueAbsences } from "./services/absences";
import { insertSlotsStatement, loadClosures } from "./services/blocks";
import { inList, runStatements } from "./services/db-utils";
import { deleteExpiredDrafts } from "./services/drafts";
import { processEmailQueue } from "./services/email-queue";
import { insertReminders } from "./services/notifications";
import { completePenalties } from "./services/penalties";

/** Programaciones por batch: si la CPU no alcanza, la siguiente ejecución continúa. */
const CHUNK = 10;

export async function extendPublicationWindow(db: Db, now: number): Promise<void> {
	const end = publicationEnd(now);
	const templates = await db.all<SlotTemplate>(sql`
		SELECT id, medico_id AS doctorId, consultorio_id AS roomId, weekdays, start_minute AS startMinute,
			end_minute AS endMinute, valid_from_at AS validFromAt, valid_to_at AS validToAt,
			generated_until_at AS generatedUntilAt
		FROM horario_atencion
		WHERE deactivated_at IS NULL AND valid_to_at > ${now} AND generated_until_at < ${end}`);
	if (templates.length === 0) return;
	const closures = await loadClosures(db, now);
	for (let index = 0; index < templates.length; index += CHUNK) {
		const chunk = templates.slice(index, index + CHUNK);
		await runStatements(db, [
			insertSlotsStatement(generateSlots({ templates: chunk, closures, now })),
			sql`UPDATE horario_atencion SET generated_until_at = ${end} WHERE id IN ${inList(chunk.map((t) => t.id))}`,
		]);
	}
}

/** Debe coincidir con `triggers.crons` de wrangler.jsonc. */
const DAILY_CRON = "0 5 * * *";

export async function scheduled(
	controller: Pick<ScheduledController, "scheduledTime" | "cron">,
	env: Bindings,
): Promise<void> {
	const db = getDb(env);
	const steps =
		controller.cron === DAILY_CRON
			? [completePenalties, extendPublicationWindow, deleteExpiredDrafts]
			: [markOverdueAbsences, insertReminders, (database: Db, now: number) => processEmailQueue(database, env, now)];
	// Un paso que falla no impide los siguientes; la próxima ejecución lo reintenta.
	for (const step of steps) {
		try {
			await step(db, controller.scheduledTime);
		} catch (error) {
			logError(error);
		}
	}
}
