/** Disponibilidad (CU-04): estudiante y administrador (contracts/availability.openapi.yaml). */
import { availabilityQuery } from "@shared/schemas/appointments";
import { Hono } from "hono";
import { getDb } from "../db/client";
import type { AppEnv } from "../env";
import { requireRole } from "../middleware/role";
import { requireSession } from "../middleware/session";
import { getAvailability, listSpecialties } from "../services/availability";
import { getActivePenalty } from "../services/penalties";
import { validate } from "../validation";

export const availabilityRoutes = new Hono<AppEnv>()
	.use("/specialties", requireSession, requireRole("student", "admin"))
	.use("/availability", requireSession, requireRole("student", "admin"))
	.get("/specialties", async (c) => c.json({ items: await listSpecialties(getDb(c.env), Date.now()) }))
	.get("/availability", validate("query", availabilityQuery), async (c) => {
		const { doctorId, weekStart, month } = c.req.valid("query");
		const db = getDb(c.env);
		const now = Date.now();
		const { user } = c.get("auth");
		const availability = await getAvailability(db, { doctorId, weekStart, month, now });
		const penalty = user.role === "student" ? await getActivePenalty(db, user.id, now) : null;
		return c.json({ ...availability, penalty });
	});
