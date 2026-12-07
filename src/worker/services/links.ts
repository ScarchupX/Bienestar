/**
 * Enlaces de un solo uso para fijar contraseña (research R6): activación (72 h) y restablecimiento
 * (30 min). Token de 32 bytes en base64url; en la base solo su SHA-256. Emitir uno nuevo reemplaza
 * los vigentes del mismo usuario y tipo (FR-022, FR-027).
 */
import { and, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "../db/client";
import { enlaceAcceso } from "../db/schema";
import { newToken, sha256Base64Url } from "./sessions";

export type LinkType = "activation" | "reset";
export type LinkRow = typeof enlaceAcceso.$inferSelect;

export const ACTIVATION_TTL_MS = 72 * 60 * 60 * 1000;
export const RESET_TTL_MS = 30 * 60 * 1000;

const TTL: Record<LinkType, number> = { activation: ACTIVATION_TTL_MS, reset: RESET_TTL_MS };

/** Prepara el enlace y las sentencias (reemplazo + inserción) para un `batch`. */
export async function buildLink(
	db: Db,
	userId: string,
	type: LinkType,
	options: { now: number; createdBy?: string | null },
) {
	const token = newToken();
	const link: LinkRow = {
		id: crypto.randomUUID(),
		usuarioId: userId,
		type,
		tokenHash: await sha256Base64Url(token),
		createdAt: options.now,
		expiresAt: options.now + TTL[type],
		usedAt: null,
		supersededAt: null,
		createdBy: options.createdBy ?? null,
	};
	const statements = [
		db
			.update(enlaceAcceso)
			.set({ supersededAt: options.now })
			.where(
				and(
					eq(enlaceAcceso.usuarioId, userId),
					eq(enlaceAcceso.type, type),
					isNull(enlaceAcceso.usedAt),
					isNull(enlaceAcceso.supersededAt),
				),
			),
		db.insert(enlaceAcceso).values(link),
	] as const;
	return { token, link, statements };
}

export async function issueLink(db: Db, userId: string, type: LinkType, options: { now: number; createdBy?: string | null }) {
	const { token, link, statements } = await buildLink(db, userId, type, options);
	await db.batch(statements);
	return { token, link };
}

/** Enlace vigente: no usado, no reemplazado y sin vencer. */
export async function findValidLink(db: Db, token: string, now: number): Promise<LinkRow | null> {
	const tokenHash = await sha256Base64Url(token);
	const row = await db.query.enlaceAcceso.findFirst({
		where: and(
			eq(enlaceAcceso.tokenHash, tokenHash),
			isNull(enlaceAcceso.usedAt),
			isNull(enlaceAcceso.supersededAt),
			gt(enlaceAcceso.expiresAt, now),
		),
	});
	return row ?? null;
}
