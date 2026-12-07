/** Administración de usuarios (CU-03): solo el rol admin (contracts/users.openapi.yaml). */
import { idSchema } from "@shared/schemas/common";
import { changeStatusInput, createUserInput, listUsersQuery, pageQuery, updateUserInput } from "@shared/schemas/users";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { getDb } from "../db/client";
import type { AppEnv } from "../env";
import { requireRole } from "../middleware/role";
import { requireSession } from "../middleware/session";
import {
	changeUserStatus,
	createUser,
	getUserDetail,
	listSecurityEvents,
	listUsers,
	sendAdminLink,
	updateUser,
} from "../services/users";
import { validate } from "../validation";

const idParam = z.object({ id: idSchema });

/** Origen de la petición, para armar los enlaces de los correos. */
export function baseUrlOf(c: Context): string {
	return new URL(c.req.url).origin;
}

export const adminUserRoutes = new Hono<AppEnv>()
	.use("/admin/users", requireSession, requireRole("admin"))
	.use("/admin/users/*", requireSession, requireRole("admin"))
	.get("/admin/users", validate("query", listUsersQuery), async (c) => {
		return c.json(await listUsers(getDb(c.env), c.req.valid("query")));
	})
	.post("/admin/users", validate("json", createUserInput), async (c) => {
		const detail = await createUser(getDb(c.env), {
			input: c.req.valid("json"),
			actorId: c.get("auth").user.id,
			baseUrl: baseUrlOf(c),
			now: Date.now(),
		});
		return c.json(detail, 201);
	})
	.get("/admin/users/:id", validate("param", idParam), async (c) => {
		return c.json(await getUserDetail(getDb(c.env), c.req.valid("param").id));
	})
	.patch("/admin/users/:id", validate("param", idParam), validate("json", updateUserInput), async (c) => {
		const detail = await updateUser(getDb(c.env), {
			id: c.req.valid("param").id,
			input: c.req.valid("json"),
			actorId: c.get("auth").user.id,
			now: Date.now(),
		});
		return c.json(detail);
	})
	.post("/admin/users/:id/status", validate("param", idParam), validate("json", changeStatusInput), async (c) => {
		const detail = await changeUserStatus(getDb(c.env), {
			userId: c.req.valid("param").id,
			actorId: c.get("auth").user.id,
			input: c.req.valid("json"),
			now: Date.now(),
		});
		return c.json(detail);
	})
	.post("/admin/users/:id/activation-link", validate("param", idParam), async (c) => {
		await sendAdminLink(getDb(c.env), {
			userId: c.req.valid("param").id,
			actorId: c.get("auth").user.id,
			baseUrl: baseUrlOf(c),
			type: "activation",
			now: Date.now(),
		});
		return c.body(null, 202);
	})
	.post("/admin/users/:id/reset-link", validate("param", idParam), async (c) => {
		await sendAdminLink(getDb(c.env), {
			userId: c.req.valid("param").id,
			actorId: c.get("auth").user.id,
			baseUrl: baseUrlOf(c),
			type: "reset",
			now: Date.now(),
		});
		return c.body(null, 202);
	})
	.get("/admin/users/:id/security-events", validate("param", idParam), validate("query", pageQuery), async (c) => {
		return c.json(await listSecurityEvents(getDb(c.env), c.req.valid("param").id, c.req.valid("query").page));
	});
