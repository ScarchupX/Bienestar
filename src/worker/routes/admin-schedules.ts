/** Horarios de atención (CU-15): solo el rol admin (contracts/schedules.openapi.yaml). */
import { idSchema } from "@shared/schemas/common";
import {
	agendaQuery,
	closureInput,
	doctorQuery,
	scheduleDeactivateInput,
	scheduleInput,
	scheduleUpdateInput,
} from "@shared/schemas/schedules";
import { Hono } from "hono";
import { z } from "zod";
import { getDb } from "../db/client";
import type { AppEnv } from "../env";
import { requireRole } from "../middleware/role";
import { requireSession } from "../middleware/session";
import {
	createSchedule,
	deactivateSchedule,
	getAgenda,
	getScheduleCatalogs,
	listSchedules,
	updateSchedule,
} from "../services/schedules";
import { createClosure, listClosures, reopenBlock, reopenClosure } from "../services/closures";
import { validate } from "../validation";

const idParam = z.object({ id: idSchema });

export const adminScheduleRoutes = new Hono<AppEnv>()
	.use("/admin/schedule-catalogs", requireSession, requireRole("admin"))
	.use("/admin/schedules", requireSession, requireRole("admin"))
	.use("/admin/closures", requireSession, requireRole("admin"))
	.use("/admin/closures/*", requireSession, requireRole("admin"))
	.use("/admin/blocks/*", requireSession, requireRole("admin"))
	.use("/admin/schedules/*", requireSession, requireRole("admin"))
	.use("/admin/agenda", requireSession, requireRole("admin"))
	.get("/admin/schedule-catalogs", async (c) => c.json(await getScheduleCatalogs(getDb(c.env), Date.now())))
	.get("/admin/schedules", validate("query", doctorQuery), async (c) =>
		c.json({ items: await listSchedules(getDb(c.env), c.req.valid("query").doctorId, Date.now()) }),
	)
	.post("/admin/schedules", validate("json", scheduleInput), async (c) => {
		const result = await createSchedule(getDb(c.env), {
			input: c.req.valid("json"),
			actorId: c.get("auth").user.id,
			now: Date.now(),
		});
		return c.json(result, 201);
	})
	.patch("/admin/schedules/:id", validate("param", idParam), validate("json", scheduleUpdateInput), async (c) => {
		const schedule = await updateSchedule(getDb(c.env), {
			id: c.req.valid("param").id,
			input: c.req.valid("json"),
			actorId: c.get("auth").user.id,
			now: Date.now(),
		});
		return c.json(schedule);
	})
	.post("/admin/schedules/:id/deactivate", validate("param", idParam), validate("json", scheduleDeactivateInput), async (c) => {
		await deactivateSchedule(getDb(c.env), {
			id: c.req.valid("param").id,
			input: c.req.valid("json"),
			actorId: c.get("auth").user.id,
			now: Date.now(),
		});
		return c.body(null, 204);
	})
	.get("/admin/agenda", validate("query", agendaQuery), async (c) => {
		const { doctorId, weekStart } = c.req.valid("query");
		return c.json({ blocks: await getAgenda(getDb(c.env), doctorId, weekStart, Date.now()) });
	})
	.get("/admin/closures", async (c) => c.json({ items: await listClosures(getDb(c.env), Date.now()) }))
	.post("/admin/closures", validate("json", closureInput), async (c) =>
		c.json(
			await createClosure(getDb(c.env), { input: c.req.valid("json"), actorId: c.get("auth").user.id, now: Date.now() }),
			201,
		),
	)
	.post("/admin/closures/:id/reopen", validate("param", idParam), async (c) => {
		await reopenClosure(getDb(c.env), { id: c.req.valid("param").id, actorId: c.get("auth").user.id, now: Date.now() });
		return c.body(null, 204);
	})
	.post("/admin/blocks/:id/reopen", validate("param", idParam), async (c) => {
		await reopenBlock(getDb(c.env), { id: c.req.valid("param").id, actorId: c.get("auth").user.id, now: Date.now() });
		return c.body(null, 204);
	});
