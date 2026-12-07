/** Inicio y cierre de sesión (CU-01; FR-001 a FR-007; research R3, R5). */
import { loginInput, passwordResetRequestInput } from "@shared/schemas/auth";
import { homePathFor } from "@shared/roles";
import { and, count, eq, gt, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../db/client";
import { enlaceAcceso, sesion, usuario } from "../db/schema";
import { OutboxEmailSender } from "../email/outbox-email-sender";
import { activationEmail, resetEmail } from "../email/templates";
import type { AppEnv } from "../env";
import { AppError } from "../errors";
import { requireSession } from "../middleware/session";
import { buildEventStatement, recordEvent } from "../services/audit";
import { clearSessionCookie, sessionCookie } from "../services/cookies";
import { lockRemainingSeconds, registerFailure, resetFailures } from "../services/lockout";
import { hashDummy, hashPassword, needsRehash, verifyPassword } from "../services/password";
import { loadRoleProfile, toSessionUser } from "../services/session-user";
import { buildLink } from "../services/links";
import { buildSession, revokeSession } from "../services/sessions";
import { baseUrlOf } from "./admin-users";
import { validate } from "../validation";

const INSTITUTIONAL = /@unsch\.edu\.pe$/;

/** Máximo de solicitudes de recuperación por cuenta en una hora (FR-021, research R5, CHK004). */
export const RESET_REQUESTS_PER_HOUR = 3;
const HOUR_MS = 60 * 60 * 1000;
const RESET_NEUTRAL = "Si el correo está registrado, recibirá un enlace para restablecer su contraseña.";

export const authRoutes = new Hono<AppEnv>()
	.post("/auth/login", validate("json", loginInput), async (c) => {
		const db = getDb(c.env);
		const { email, password } = c.req.valid("json");
		const now = Date.now();

		const user = INSTITUTIONAL.test(email)
			? await db.query.usuario.findFirst({ where: eq(usuario.email, email) })
			: undefined;

		// Correo inexistente o de otro dominio: mismo tiempo de respuesta y mismo mensaje (R5).
		if (!user) {
			await hashDummy(password);
			await recordEvent(db, "LOGIN_FAILED", { detail: { reason: "unknown_account" }, at: now });
			throw new AppError("INVALID_CREDENTIALS");
		}

		const remaining = lockRemainingSeconds(user, now);
		if (remaining !== null) {
			await recordEvent(db, "LOGIN_FAILED", { target: user.id, detail: { reason: "locked" }, at: now });
			throw new AppError("ACCOUNT_LOCKED", { retryAfterSeconds: remaining });
		}

		if (!user.passwordHash || !user.passwordSalt || !user.passwordIterations || user.activatedAt === null) {
			await hashDummy(password);
			await recordEvent(db, "LOGIN_FAILED", { target: user.id, detail: { reason: "activation_pending" }, at: now });
			throw new AppError("INVALID_CREDENTIALS");
		}

		const stored = { hash: user.passwordHash, salt: user.passwordSalt, iterations: user.passwordIterations };
		if (!(await verifyPassword(password, stored))) {
			const failure = registerFailure(db, user.id, user, now);
			await db.batch([failure.statements[0]!, ...failure.statements.slice(1)]);
			if (failure.locked) throw new AppError("ACCOUNT_LOCKED", { retryAfterSeconds: failure.retryAfterSeconds! });
			throw new AppError("INVALID_CREDENTIALS");
		}

		// El estado solo se revela con la contraseña correcta (FR-003).
		if (user.status === "suspended") throw new AppError("ACCOUNT_SUSPENDED");
		if (user.status === "inactive") throw new AppError("ACCOUNT_INACTIVE");
		const profile = await loadRoleProfile(db, user.id, user.role);
		if (!profile) throw new AppError("ACCOUNT_WITHOUT_ROLE");

		const update = resetFailures(now);
		if (needsRehash(stored)) {
			const rehashed = await hashPassword(password);
			Object.assign(update, {
				passwordHash: rehashed.hash,
				passwordSalt: rehashed.salt,
				passwordIterations: rehashed.iterations,
			});
		}
		const { token, session } = await buildSession(user.id, now);
		await db.batch([
			db.update(usuario).set(update).where(eq(usuario.id, user.id)),
			db.insert(sesion).values(session),
			buildEventStatement(db, "LOGIN_SUCCEEDED", { target: user.id, at: now }),
		]);

		c.header("Set-Cookie", sessionCookie(token));
		return c.json({ user: toSessionUser(user, profile), homePath: homePathFor(user.role) });
	})
	.post("/auth/password-reset", validate("json", passwordResetRequestInput), async (c) => {
		const db = getDb(c.env);
		const { email } = c.req.valid("json");
		const now = Date.now();
		const user = INSTITUTIONAL.test(email) ? await db.query.usuario.findFirst({ where: eq(usuario.email, email) }) : undefined;

		// Respuesta neutra siempre; solo las cuentas activas reciben un enlace (FR-021).
		if (user && user.status === "active") {
			const [recent] = await db
				.select({ total: count() })
				.from(enlaceAcceso)
				.where(and(eq(enlaceAcceso.usuarioId, user.id), isNull(enlaceAcceso.createdBy), gt(enlaceAcceso.createdAt, now - HOUR_MS)));
			if ((recent?.total ?? 0) < RESET_REQUESTS_PER_HOUR) {
				// Con la activación pendiente se envía un enlace de activación.
				const type = user.activatedAt === null ? "activation" : "reset";
				const link = await buildLink(db, user.id, type, { now });
				const template = type === "activation" ? activationEmail : resetEmail;
				const message = template({ baseUrl: baseUrlOf(c), token: link.token, fullName: `${user.firstNames} ${user.lastNames}` });
				await db.batch([
					link.statements[0],
					link.statements[1],
					new OutboxEmailSender(db).buildStatement({ to: user.email, userId: user.id, ...message }, now).statement,
					buildEventStatement(db, "PASSWORD_RESET_REQUESTED", { target: user.id, detail: { linkType: type }, at: now }),
				]);
			}
		}
		return c.json({ message: RESET_NEUTRAL }, 202);
	})
	.get("/auth/session", requireSession, async (c) => {
		const { user } = c.get("auth");
		const profile = await loadRoleProfile(getDb(c.env), user.id, user.role);
		return c.json({ user: toSessionUser(user, profile), homePath: homePathFor(user.role) });
	})
	.post("/auth/logout", requireSession, async (c) => {
		const db = getDb(c.env);
		const { sessionId, user } = c.get("auth");
		const now = Date.now();
		await revokeSession(db, sessionId, "logout", now);
		await recordEvent(db, "LOGOUT", { target: user.id, at: now });
		c.header("Set-Cookie", clearSessionCookie());
		return c.body(null, 204);
	});
