/** Panel (CU-16), penalidades e inasistencias (CU-10): solo el rol admin (contracts/penalties.md). */
import { idSchema } from "@shared/schemas/common";
import { penaltyListQuery, resolutionInput } from "@shared/schemas/dbu";
import { pageQuery } from "@shared/schemas/users";
import { Hono } from "hono";
import { z } from "zod";
import { getDb } from "../db/client";
import type { AppEnv } from "../env";
import { requireRole } from "../middleware/role";
import { requireSession } from "../middleware/session";
import { confirmAbsence, justifyAbsence, listAbsences } from "../services/absences";
import { getDashboard } from "../services/dashboard";
import { listPenalties, revokePenalty } from "../services/penalties";
import { validate } from "../validation";

const idParam = z.object({ id: idSchema });

export const adminPenaltyRoutes = new Hono<AppEnv>()
	.use("/admin/dashboard", requireSession, requireRole("admin"))
	.use("/admin/penalties", requireSession, requireRole("admin"))
	.use("/admin/penalties/*", requireSession, requireRole("admin"))
	.use("/admin/absences", requireSession, requireRole("admin"))
	.use("/admin/absences/*", requireSession, requireRole("admin"))
	.get("/admin/dashboard", async (c) => c.json(await getDashboard(getDb(c.env), Date.now())))
	.get("/admin/penalties", validate("query", penaltyListQuery), async (c) =>
		c.json(await listPenalties(getDb(c.env), { ...c.req.valid("query"), now: Date.now() })),
	)
	.post("/admin/penalties/:id/revoke", validate("param", idParam), validate("json", resolutionInput), async (c) =>
		c.json(
			await revokePenalty(getDb(c.env), {
				id: c.req.valid("param").id,
				adminId: c.get("auth").user.id,
				reason: c.req.valid("json").reason,
				now: Date.now(),
			}),
		),
	)
	.get("/admin/absences", validate("query", pageQuery), async (c) =>
		c.json(await listAbsences(getDb(c.env), { page: c.req.valid("query").page, now: Date.now() })),
	)
	.post("/admin/absences/:id/confirm", validate("param", idParam), async (c) =>
		c.json(
			await confirmAbsence(getDb(c.env), {
				appointmentId: c.req.valid("param").id,
				adminId: c.get("auth").user.id,
				now: Date.now(),
			}),
		),
	)
	.post("/admin/absences/:id/justify", validate("param", idParam), validate("json", resolutionInput), async (c) => {
		await justifyAbsence(getDb(c.env), {
			appointmentId: c.req.valid("param").id,
			adminId: c.get("auth").user.id,
			reason: c.req.valid("json").reason,
			now: Date.now(),
		});
		return c.body(null, 204);
	});
