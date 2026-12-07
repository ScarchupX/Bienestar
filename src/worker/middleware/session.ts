import { eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { getDb } from "../db/client";
import { sesion, usuario } from "../db/schema";
import type { AppEnv } from "../env";
import { AppError } from "../errors";
import { readSessionToken } from "../services/cookies";
import { sha256Base64Url, validateSession } from "../services/sessions";

/**
 * Exige una sesión válida y carga el usuario en `c.get("auth")` (research R8). Si la cuenta fue
 * suspendida o desactivada, responde con esa alerta en lugar de un 401 genérico (casos límite).
 */
export const requireSession = createMiddleware<AppEnv>(async (c, next) => {
	const token = readSessionToken(c.req.header("Cookie"));
	if (!token) throw new AppError("UNAUTHENTICATED");
	const db = getDb(c.env);
	const now = Date.now();
	const session = await validateSession(db, token, now);

	if (!session) {
		const revoked = await db.query.sesion.findFirst({
			columns: { revokedReason: true },
			where: eq(sesion.tokenHash, await sha256Base64Url(token)),
		});
		if (revoked?.revokedReason === "account_suspended") throw new AppError("ACCOUNT_SUSPENDED");
		if (revoked?.revokedReason === "account_inactive") throw new AppError("ACCOUNT_INACTIVE");
		throw new AppError("UNAUTHENTICATED");
	}

	const user = await db.query.usuario.findFirst({
		columns: { id: true, email: true, role: true, status: true, firstNames: true, lastNames: true },
		where: eq(usuario.id, session.usuarioId),
	});
	if (!user) throw new AppError("UNAUTHENTICATED");
	if (user.status === "suspended") throw new AppError("ACCOUNT_SUSPENDED");
	if (user.status === "inactive") throw new AppError("ACCOUNT_INACTIVE");

	c.set("auth", {
		sessionId: session.id,
		user: { id: user.id, email: user.email, role: user.role, firstNames: user.firstNames, lastNames: user.lastNames },
	});
	await next();
});
