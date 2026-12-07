import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { OutboxEmailSender } from "../../src/worker/email/outbox-email-sender";
import { apiFetch, createTestUser, json, loginAs } from "./helpers";

describe("Bandeja de correo simulada (FR-023)", () => {
	it("lista sin cuerpo, del más reciente al más antiguo; abrir con enlace registra OUTBOX_MESSAGE_OPENED", async () => {
		const adminUser = await createTestUser({ role: "admin" });
		const admin = await loginAs(adminUser);
		const sender = new OutboxEmailSender(getDb(env));
		const now = Date.now();
		const plain = await sender.send({ to: "a@unsch.edu.pe", subject: "Aviso sin enlace", bodyText: "Hola", containsLink: false }, now - 1000);
		const withLink = await sender.send(
			{ to: "b@unsch.edu.pe", subject: "Activa tu cuenta", bodyText: "https://x/activar?token=abc", containsLink: true },
			now,
		);

		const list = await json<{ items: Record<string, unknown>[]; meta: { total: number } }>(await apiFetch("/admin/outbox", { cookie: admin }));
		const ids = list.items.map((item) => item.id);
		expect(ids.indexOf(withLink)).toBeLessThan(ids.indexOf(plain));
		expect(list.items[0]).toEqual({ id: withLink, toEmail: "b@unsch.edu.pe", subject: "Activa tu cuenta", containsLink: true, createdAt: now });
		expect(list.items[0]).not.toHaveProperty("bodyText");

		const opened = await apiFetch(`/admin/outbox/${withLink}`, { cookie: admin });
		expect(opened.status).toBe(200);
		expect(await json(opened)).toMatchObject({ bodyText: "https://x/activar?token=abc", containsLink: true });
		await apiFetch(`/admin/outbox/${plain}`, { cookie: admin });
		const events = await env.DB.prepare("SELECT detail FROM evento_seguridad WHERE type = 'OUTBOX_MESSAGE_OPENED' AND actor_usuario_id = ?")
			.bind(adminUser.id)
			.all<{ detail: string }>();
		expect(events.results).toHaveLength(1);
		expect(JSON.parse(events.results[0]!.detail)).toEqual({ subject: "Activa tu cuenta" });
	});

	it("id inexistente → 404", async () => {
		const admin = await loginAs(await createTestUser({ role: "admin" }));
		expect((await apiFetch(`/admin/outbox/${crypto.randomUUID()}`, { cookie: admin })).status).toBe(404);
	});
});
