import type { Role } from "@shared/roles";
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../env";
import { AppError } from "../errors";

/** Autorización por rol en el servidor (constitución IV, FR-010). Va después de `requireSession`. */
export function requireRole(...roles: Role[]) {
	return createMiddleware<AppEnv>(async (c, next) => {
		if (!roles.includes(c.get("auth").user.role)) throw new AppError("FORBIDDEN");
		await next();
	});
}
