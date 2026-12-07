/**
 * Bloqueo temporal por intentos fallidos (FR-004, research R5): el 5.º fallo consecutivo bloquea la
 * cuenta 15 minutos. El contador no caduca con el tiempo; solo lo reinicia un ingreso correcto, un
 * restablecimiento o el fin de un bloqueo.
 */
import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { usuario } from "../db/schema";
import { buildEventStatement } from "./audit";

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_DURATION_MS = 15 * 60 * 1000;

export interface LockState {
	failedLoginCount: number;
	lockedUntil: number | null;
}

/** Segundos que faltan para que termine el bloqueo, o null si la cuenta no está bloqueada. */
export function lockRemainingSeconds(state: LockState, now: number): number | null {
	if (state.lockedUntil === null || state.lockedUntil <= now) return null;
	return Math.ceil((state.lockedUntil - now) / 1000);
}

/**
 * Sentencias que registran un fallo de contraseña. Si un bloqueo anterior ya venció, el contador
 * empieza de nuevo en 1.
 */
export function registerFailure(db: Db, userId: string, state: LockState, now: number) {
	const previous = state.lockedUntil !== null && state.lockedUntil <= now ? 0 : state.failedLoginCount;
	const count = previous + 1;
	const locked = count >= MAX_FAILED_ATTEMPTS;
	const lockedUntil = locked ? now + LOCK_DURATION_MS : null;
	const statements = [
		db
			.update(usuario)
			.set({ failedLoginCount: count, lockedUntil, updatedAt: now })
			.where(eq(usuario.id, userId)),
		buildEventStatement(db, "LOGIN_FAILED", { target: userId, detail: { reason: "wrong_password" }, at: now }),
	];
	if (locked) statements.push(buildEventStatement(db, "ACCOUNT_LOCKED", { target: userId, at: now }));
	return { statements, locked, retryAfterSeconds: locked ? LOCK_DURATION_MS / 1000 : null };
}

/** Reinicia el contador y levanta el bloqueo (ingreso correcto). */
export function resetFailures(now: number): Partial<typeof usuario.$inferInsert> {
	return { failedLoginCount: 0, lockedUntil: null, updatedAt: now };
}
