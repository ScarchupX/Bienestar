/** Recordatorios y bandeja de notificaciones (CU-11; FR-010, FR-012). */
import { DAY_MS } from "@shared/datetime";
import { renderNotification, type NotificationData, type NotificationList, type NotificationType } from "@shared/notifications";
import { sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { PAGE_SIZE, pageMeta } from "./users";

const HOUR_MS = 3_600_000;

/**
 * Un recordatorio por horario de cita Programada, entre 24 y 23 horas antes; no si se reservó o
 * reprogramó con menos de 24 horas (research R5).
 */
export async function insertReminders(db: Db, now: number): Promise<void> {
	await db.run(sql`
		INSERT OR IGNORE INTO notificacion (id, usuario_id, type, data, dedupe_key, created_at)
		SELECT lower(hex(randomblob(16))), c.estudiante_id, 'appointment_reminder',
			json_object('patient', u.first_names || ' ' || u.last_names, 'code', c.code, 'startsAt', c.starts_at,
				'doctor', d.first_names || ' ' || d.last_names, 'specialty', e.name, 'room', r.name),
			'reminder:' || c.id || ':' || c.starts_at, ${now}
		FROM cita c
		JOIN usuario u ON u.id = c.estudiante_id
		JOIN usuario d ON d.id = c.medico_id
		JOIN especialidad e ON e.id = c.especialidad_id
		JOIN consultorio r ON r.id = c.consultorio_id
		WHERE c.status = 'scheduled' AND c.starts_at >= ${now + 23 * HOUR_MS} AND c.starts_at <= ${now + DAY_MS}
			AND COALESCE((SELECT MAX(h.occurred_at) FROM historial_cambio_cita h
				WHERE h.cita_id = c.id AND h.type IN ('booked', 'rescheduled')), c.created_at) <= c.starts_at - ${DAY_MS}`);
}

export async function listNotifications(db: Db, userId: string, page: number): Promise<NotificationList> {
	const [counts] = await db.all<{ total: number; unread: number | null }>(sql`
		SELECT COUNT(*) AS total, SUM(read_at IS NULL) AS unread FROM notificacion WHERE usuario_id = ${userId}`);
	const rows = await db.all<{ id: string; type: NotificationType; data: string; createdAt: number; readAt: number | null }>(sql`
		SELECT id, type, data, created_at AS createdAt, read_at AS readAt FROM notificacion
		WHERE usuario_id = ${userId}
		ORDER BY created_at DESC, rowid DESC
		LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`);
	return {
		unread: counts?.unread ?? 0,
		items: rows.map(({ data, ...row }) => ({ ...row, ...renderNotification(row.type, JSON.parse(data) as NotificationData) })),
		meta: pageMeta(page, counts?.total ?? 0),
	};
}

/** Una notificación ajena responde igual que una que no existe. */
export async function markRead(db: Db, userId: string, id: string, now: number): Promise<void> {
	const result = await db.run(
		sql`UPDATE notificacion SET read_at = COALESCE(read_at, ${now}) WHERE id = ${id} AND usuario_id = ${userId}`,
	);
	if (!result.meta.changes) throw new AppError("NOT_FOUND");
}

export async function markAllRead(db: Db, userId: string, now: number): Promise<void> {
	await db.run(sql`UPDATE notificacion SET read_at = ${now} WHERE usuario_id = ${userId} AND read_at IS NULL`);
}
