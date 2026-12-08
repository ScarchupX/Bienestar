import type { Role } from "@shared/roles";
import { createMiddleware } from "hono/factory";
import { getDb } from "../db/client";
import type { AppEnv } from "../env";
import { AppError } from "../errors";
import { denyClinical } from "../services/clinical-access";
import type { AuditResource } from "../services/clinical-audit";

/** Autorización por rol en el servidor (constitución IV, FR-010). Va después de `requireSession`. */
export function requireRole(...roles: Role[]) {
	return createMiddleware<AppEnv>(async (c, next) => {
		if (!roles.includes(c.get("auth").user.role)) throw new AppError("FORBIDDEN");
		await next();
	});
}

/** Como `requireRole`, para rutas clínicas: el rechazo queda auditado (FR-029). */
export function requireClinicalRole(role: Role, resourceType: AuditResource) {
	return createMiddleware<AppEnv>(async (c, next) => {
		const { user } = c.get("auth");
		if (user.role !== role) {
			await denyClinical(getDb(c.env), { actorId: user.id, resourceType, now: Date.now() });
		}
		await next();
	});
}
