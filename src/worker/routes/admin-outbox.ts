/** Bandeja de correo simulada (FR-023, FR-034): solo el rol admin. */
import { idSchema } from "@shared/schemas/common";
import { pageQuery } from "@shared/schemas/users";
import { count, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { getDb } from "../db/client";
import { correoSimulado } from "../db/schema";
import type { AppEnv } from "../env";
import { AppError } from "../errors";
import { requireRole } from "../middleware/role";
import { requireSession } from "../middleware/session";
import { recordEvent } from "../services/audit";
import { PAGE_SIZE, pageMeta } from "../services/users";
import { validate } from "../validation";

export const adminOutboxRoutes = new Hono<AppEnv>()
	.use("/admin/outbox", requireSession, requireRole("admin"))
	.use("/admin/outbox/*", requireSession, requireRole("admin"))
	.get("/admin/outbox", validate("query", pageQuery), async (c) => {
		const db = getDb(c.env);
		const { page } = c.req.valid("query");
		const [totalRow] = await db.select({ total: count() }).from(correoSimulado);
		const rows = await db
			.select({
				id: correoSimulado.id,
				toEmail: correoSimulado.toEmail,
				subject: correoSimulado.subject,
				containsLink: correoSimulado.containsLink,
				createdAt: correoSimulado.createdAt,
			})
			.from(correoSimulado)
			.orderBy(desc(correoSimulado.createdAt), desc(correoSimulado.id))
			.limit(PAGE_SIZE)
			.offset((page - 1) * PAGE_SIZE);
		return c.json({
			items: rows.map((row) => ({ ...row, containsLink: row.containsLink === 1 })),
			meta: pageMeta(page, totalRow?.total ?? 0),
		});
	})
	.get("/admin/outbox/:id", validate("param", z.object({ id: idSchema })), async (c) => {
		const db = getDb(c.env);
		const message = await db.query.correoSimulado.findFirst({ where: eq(correoSimulado.id, c.req.valid("param").id) });
		if (!message) throw new AppError("NOT_FOUND");
		if (message.containsLink === 1) {
			await recordEvent(db, "OUTBOX_MESSAGE_OPENED", {
				target: message.usuarioId,
				actor: c.get("auth").user.id,
				detail: { subject: message.subject },
			});
		}
		return c.json({
			id: message.id,
			toEmail: message.toEmail,
			subject: message.subject,
			bodyText: message.bodyText,
			containsLink: message.containsLink === 1,
			createdAt: message.createdAt,
		});
	});
