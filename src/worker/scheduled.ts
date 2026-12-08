/** Cron diario: extiende la ventana de 4 semanas (research R3) y borra borradores vencidos. */
import { generateSlots, publicationEnd, type SlotTemplate } from "@shared/slots";
import { sql } from "drizzle-orm";
import { getDb, type Db } from "./db/client";
import type { Bindings } from "./env";
import { insertSlotsStatement, loadClosures } from "./services/blocks";
import { inList, runStatements } from "./services/db-utils";
import { deleteExpiredDrafts } from "./services/drafts";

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

export async function scheduled(controller: Pick<ScheduledController, "scheduledTime">, env: Bindings): Promise<void> {
	const db = getDb(env);
	await extendPublicationWindow(db, controller.scheduledTime);
	await deleteExpiredDrafts(db, controller.scheduledTime);
}
