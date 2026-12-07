/** Catálogos para el formulario de usuarios: especialidades y escuelas (solo admin). */
import { asc } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../db/client";
import { escuelaProfesional, especialidad } from "../db/schema";
import type { AppEnv } from "../env";
import { requireRole } from "../middleware/role";
import { requireSession } from "../middleware/session";

export const adminCatalogRoutes = new Hono<AppEnv>()
	.use("/admin/catalogs", requireSession, requireRole("admin"))
	.get("/admin/catalogs", async (c) => {
		const db = getDb(c.env);
		const [specialties, schools] = await Promise.all([
			db
				.select({ id: especialidad.id, name: especialidad.name, bookable: especialidad.bookable })
				.from(especialidad)
				.orderBy(asc(especialidad.name)),
			db
				.select({ id: escuelaProfesional.id, name: escuelaProfesional.name, faculty: escuelaProfesional.faculty })
				.from(escuelaProfesional)
				.orderBy(asc(escuelaProfesional.name)),
		]);
		return c.json({ specialties: specialties.map((s) => ({ ...s, bookable: s.bookable === 1 })), schools });
	});
