/**
 * Sesiones con estado en D1 (research R3): token aleatorio de 32 bytes en la cookie; en la base
 * solo su SHA-256. Caducidad deslizante de 8 h (FR-007); se permiten varias sesiones por usuario.
 */
import { and, eq, gt, isNull, ne } from "drizzle-orm";
import type { Db } from "../db/client";
import { sesion } from "../db/schema";
import { bytesToBase64Url, randomBytes } from "../lib/encoding";

export const SESSION_IDLE_MS = 8 * 60 * 60 * 1000;
/** Para no escribir en D1 en cada petición, la actividad se guarda cada 5 minutos como máximo. */
export const ACTIVITY_REFRESH_MS = 5 * 60 * 1000;

export type RevokeReason = NonNullable<typeof sesion.$inferSelect.revokedReason>;
export type SessionRow = typeof sesion.$inferSelect;

export async function sha256Base64Url(value: string): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
	return bytesToBase64Url(new Uint8Array(digest));
}

export function newToken(): string {
	return bytesToBase64Url(randomBytes(32));
}

/** Datos de una sesión nueva (para insertarla dentro de un batch). Nunca se reutiliza un token. */
export async function buildSession(userId: string, now: number): Promise<{ token: string; session: SessionRow }> {
	const token = newToken();
	const session: SessionRow = {
		id: crypto.randomUUID(),
		usuarioId: userId,
		tokenHash: await sha256Base64Url(token),
		createdAt: now,
		lastActivityAt: now,
		expiresAt: now + SESSION_IDLE_MS,
		revokedAt: null,
		revokedReason: null,
	};
	return { token, session };
}

export async function createSession(db: Db, userId: string, now: number) {
	const built = await buildSession(userId, now);
	await db.insert(sesion).values(built.session);
	return built;
}

/** Devuelve la sesión vigente del token y renueva su actividad, o null. */
export async function validateSession(db: Db, token: string, now: number): Promise<SessionRow | null> {
	const tokenHash = await sha256Base64Url(token);
	const row = await db.query.sesion.findFirst({
		where: and(eq(sesion.tokenHash, tokenHash), isNull(sesion.revokedAt), gt(sesion.expiresAt, now)),
	});
	if (!row) return null;
	if (now - row.lastActivityAt > ACTIVITY_REFRESH_MS) {
		const expiresAt = now + SESSION_IDLE_MS;
		await db.update(sesion).set({ lastActivityAt: now, expiresAt }).where(eq(sesion.id, row.id));
		return { ...row, lastActivityAt: now, expiresAt };
	}
	return row;
}

export function revokeSessionStatement(db: Db, sessionId: string, reason: RevokeReason, now: number) {
	return db
		.update(sesion)
		.set({ revokedAt: now, revokedReason: reason })
		.where(and(eq(sesion.id, sessionId), isNull(sesion.revokedAt)));
}

export async function revokeSession(db: Db, sessionId: string, reason: RevokeReason, now: number) {
	await revokeSessionStatement(db, sessionId, reason, now);
}

/** Sentencia que revoca todas las sesiones abiertas del usuario (para usarla dentro de un batch). */
export function revokeAllStatement(db: Db, userId: string, reason: RevokeReason, now: number, exceptSessionId?: string) {
	const conditions = [eq(sesion.usuarioId, userId), isNull(sesion.revokedAt)];
	if (exceptSessionId) conditions.push(ne(sesion.id, exceptSessionId));
	return db
		.update(sesion)
		.set({ revokedAt: now, revokedReason: reason })
		.where(and(...conditions));
}

export async function revokeAllForUser(
	db: Db,
	userId: string,
	reason: RevokeReason,
	now: number,
	exceptSessionId?: string,
) {
	await revokeAllStatement(db, userId, reason, now, exceptSessionId);
}
