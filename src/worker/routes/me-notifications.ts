/** Notificaciones propias, para cualquier rol (contracts/notifications.md). */
import { idSchema } from "@shared/schemas/common";
import { pageQuery } from "@shared/schemas/users";
import { Hono } from "hono";
import { z } from "zod";
import { getDb } from "../db/client";
import type { AppEnv } from "../env";
import { requireSession } from "../middleware/session";
import { listNotifications, markAllRead, markRead } from "../services/notifications";
import { validate } from "../validation";

export const meNotificationRoutes = new Hono<AppEnv>()
	.use("/me/notifications", requireSession)
	.use("/me/notifications/*", requireSession)
	.get("/me/notifications", validate("query", pageQuery), async (c) =>
		c.json(await listNotifications(getDb(c.env), c.get("auth").user.id, c.req.valid("query").page)),
	)
	.post("/me/notifications/read-all", async (c) => {
		await markAllRead(getDb(c.env), c.get("auth").user.id, Date.now());
		return c.body(null, 204);
	})
	.post("/me/notifications/:id/read", validate("param", z.object({ id: idSchema })), async (c) => {
		await markRead(getDb(c.env), c.get("auth").user.id, c.req.valid("param").id, Date.now());
		return c.body(null, 204);
	});
