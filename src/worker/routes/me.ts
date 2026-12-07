/** Perfil propio (CU-02 RF04; FR-016 a FR-019). Siempre opera sobre el usuario de la sesión (CHK014). */
import { changePasswordInput, NOTIFICATION_TYPES, notificationPreferencesInput, updateProfileInput } from "@shared/schemas/profile";
import { eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { getDb, type Db } from "../db/client";
import { administrador, escuelaProfesional, especialidad, estudiante, medico, preferenciaNotificacion, usuario } from "../db/schema";
import type { AppEnv } from "../env";
import { AppError } from "../errors";
import { requireSession } from "../middleware/session";
import { buildEventStatement } from "../services/audit";
import { hashPassword, verifyPassword } from "../services/password";
import { revokeAllStatement } from "../services/sessions";
import { validate } from "../validation";

async function loadProfile(db: Db, userId: string) {
	const [row] = await db
		.select({
			id: usuario.id,
			email: usuario.email,
			role: usuario.role,
			firstNames: usuario.firstNames,
			lastNames: usuario.lastNames,
			dni: usuario.dni,
			phone: usuario.phone,
			passwordChangedAt: usuario.passwordChangedAt,
			studentCode: estudiante.studentCode,
			school: escuelaProfesional.name,
			cmp: medico.cmp,
			specialty: especialidad.name,
			position: administrador.position,
		})
		.from(usuario)
		.leftJoin(estudiante, eq(estudiante.usuarioId, usuario.id))
		.leftJoin(escuelaProfesional, eq(escuelaProfesional.id, estudiante.escuelaProfesionalId))
		.leftJoin(medico, eq(medico.usuarioId, usuario.id))
		.leftJoin(especialidad, eq(especialidad.id, medico.especialidadId))
		.leftJoin(administrador, eq(administrador.usuarioId, usuario.id))
		.where(eq(usuario.id, userId))
		.limit(1);
	if (!row) throw new AppError("UNAUTHENTICATED");
	// Solo los campos del rol del usuario.
	return Object.fromEntries(Object.entries(row).filter(([key, value]) => value !== null || key === "phone" || key === "passwordChangedAt"));
}

async function loadPreferences(db: Db, userId: string) {
	const rows = await db.select().from(preferenciaNotificacion).where(eq(preferenciaNotificacion.usuarioId, userId));
	// Si falta una fila se asume el correo activado (data-model).
	return {
		preferences: NOTIFICATION_TYPES.map((type) => ({
			type,
			emailEnabled: (rows.find((row) => row.notificationType === type)?.emailEnabled ?? 1) === 1,
		})),
	};
}

export const meRoutes = new Hono<AppEnv>()
	.use("/me/*", requireSession)
	.get("/me/profile", async (c) => c.json(await loadProfile(getDb(c.env), c.get("auth").user.id)))
	.patch("/me/profile", validate("json", updateProfileInput), async (c) => {
		const db = getDb(c.env);
		const userId = c.get("auth").user.id;
		const now = Date.now();
		await db.batch([
			db.update(usuario).set({ phone: c.req.valid("json").phone, version: sql`${usuario.version} + 1`, updatedAt: now }).where(eq(usuario.id, userId)),
			buildEventStatement(db, "PROFILE_UPDATED", { target: userId, actor: userId, detail: { fields: ["phone"] }, at: now }),
		]);
		return c.json(await loadProfile(db, userId));
	})
	.post("/me/password", validate("json", changePasswordInput), async (c) => {
		const db = getDb(c.env);
		const { sessionId, user } = c.get("auth");
		const { currentPassword, newPassword } = c.req.valid("json");
		const row = await db.query.usuario.findFirst({ where: eq(usuario.id, user.id) });
		const valid =
			row?.passwordHash && row.passwordSalt && row.passwordIterations
				? await verifyPassword(currentPassword, { hash: row.passwordHash, salt: row.passwordSalt, iterations: row.passwordIterations })
				: false;
		if (!valid) {
			throw new AppError("CURRENT_PASSWORD_INCORRECT", { fields: { currentPassword: "La contraseña actual no es correcta." } });
		}
		const now = Date.now();
		const stored = await hashPassword(newPassword);
		await db.batch([
			db
				.update(usuario)
				.set({
					passwordHash: stored.hash,
					passwordSalt: stored.salt,
					passwordIterations: stored.iterations,
					passwordChangedAt: now,
					updatedAt: now,
				})
				.where(eq(usuario.id, user.id)),
			revokeAllStatement(db, user.id, "password_changed", now, sessionId),
			buildEventStatement(db, "PASSWORD_CHANGED", { target: user.id, actor: user.id, at: now }),
		]);
		return c.body(null, 204);
	})
	.get("/me/notification-preferences", async (c) => c.json(await loadPreferences(getDb(c.env), c.get("auth").user.id)))
	.put("/me/notification-preferences", validate("json", notificationPreferencesInput), async (c) => {
		const db = getDb(c.env);
		const userId = c.get("auth").user.id;
		const [first, ...rest] = c.req.valid("json").preferences.map((item) =>
			db
				.insert(preferenciaNotificacion)
				.values({ usuarioId: userId, notificationType: item.type, emailEnabled: item.emailEnabled ? 1 : 0 })
				.onConflictDoUpdate({
					target: [preferenciaNotificacion.usuarioId, preferenciaNotificacion.notificationType],
					set: { emailEnabled: item.emailEnabled ? 1 : 0 },
				}),
		);
		await db.batch([first!, ...rest]);
		return c.json(await loadPreferences(db, userId));
	});
