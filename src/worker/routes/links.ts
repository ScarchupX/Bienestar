/**
 * Mecanismo compartido de fijar contraseña con un enlace (US2 activación, US3 restablecimiento).
 * FR-022, FR-024, FR-027; research R6.
 */
import { setPasswordInput, verifyLinkInput } from "@shared/schemas/auth";
import { and, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../db/client";
import { enlaceAcceso, usuario } from "../db/schema";
import type { AppEnv } from "../env";
import { AppError } from "../errors";
import { buildEventStatement } from "../services/audit";
import { findValidLink } from "../services/links";
import { hashPassword } from "../services/password";
import { revokeAllStatement } from "../services/sessions";
import { validate } from "../validation";

export const linkRoutes = new Hono<AppEnv>()
	.post("/auth/links/verify", validate("json", verifyLinkInput), async (c) => {
		const db = getDb(c.env);
		const link = await findValidLink(db, c.req.valid("json").token, Date.now());
		if (!link) throw new AppError("LINK_INVALID");
		const user = await db.query.usuario.findFirst({ columns: { email: true }, where: eq(usuario.id, link.usuarioId) });
		if (!user) throw new AppError("LINK_INVALID");
		return c.json({ type: link.type, email: user.email, expiresAt: link.expiresAt });
	})
	.post("/auth/set-password", validate("json", setPasswordInput), async (c) => {
		const db = getDb(c.env);
		const { token, password } = c.req.valid("json");
		const now = Date.now();
		const link = await findValidLink(db, token, now);
		if (!link) throw new AppError("LINK_INVALID");

		const stored = await hashPassword(password);
		const userUpdate: Partial<typeof usuario.$inferInsert> = {
			passwordHash: stored.hash,
			passwordSalt: stored.salt,
			passwordIterations: stored.iterations,
			passwordChangedAt: now,
			failedLoginCount: 0,
			lockedUntil: null,
			updatedAt: now,
		};
		// Un restablecimiento enviado a una cuenta sin activar también la activa.
		const user = await db.query.usuario.findFirst({ columns: { activatedAt: true }, where: eq(usuario.id, link.usuarioId) });
		if (link.type === "activation" || user?.activatedAt === null) userUpdate.activatedAt = now;

		// Todo o nada (constitución V): enlace usado, contraseña, sesiones revocadas y evento.
		const results = await db.batch([
			db
				.update(enlaceAcceso)
				.set({ usedAt: now })
				.where(and(eq(enlaceAcceso.id, link.id), isNull(enlaceAcceso.usedAt), isNull(enlaceAcceso.supersededAt)))
				.returning({ id: enlaceAcceso.id }),
			db.update(usuario).set(userUpdate).where(eq(usuario.id, link.usuarioId)),
			revokeAllStatement(db, link.usuarioId, "password_reset", now),
			buildEventStatement(db, "PASSWORD_SET_VIA_LINK", {
				target: link.usuarioId,
				detail: { linkType: link.type },
				at: now,
			}),
		]);
		if (results[0].length === 0) throw new AppError("LINK_INVALID");
		return c.body(null, 204);
	});
