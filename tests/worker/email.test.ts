import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { OutboxEmailSender } from "../../src/worker/email/outbox-email-sender";
import { activationEmail, resetEmail } from "../../src/worker/email/templates";
import { createTestUser } from "./helpers";

describe("correo simulado (FR-023, FR-035, research R7)", () => {
	const db = getDb(env);

	it("OutboxEmailSender.send guarda destinatario, asunto, cuerpo y contains_link", async () => {
		const user = await createTestUser();
		const sender = new OutboxEmailSender(db);
		const message = activationEmail({ baseUrl: "https://bienestar.test", token: "T".repeat(43), fullName: "Ana Prueba" });
		const id = await sender.send({ to: user.email, userId: user.id, ...message }, 5_000);
		const row = await env.DB.prepare("SELECT * FROM correo_simulado WHERE id = ?").bind(id).first<Record<string, unknown>>();
		expect(row).toMatchObject({ to_email: user.email, usuario_id: user.id, subject: message.subject, contains_link: 1, created_at: 5_000 });
		expect(row?.body_text).toBe(message.bodyText);
	});

	it("la plantilla de activación incluye el enlace /activar?token=… y la vigencia de 72 horas", () => {
		const message = activationEmail({ baseUrl: "https://bienestar.test", token: "A".repeat(43), fullName: "Ana Prueba" });
		expect(message.bodyText).toContain(`https://bienestar.test/activar?token=${"A".repeat(43)}`);
		expect(message.bodyText).toContain("72 horas");
		expect(message.containsLink).toBe(true);
		expect(message.bodyText.toLowerCase()).not.toContain("contraseña:");
	});

	it("la plantilla de restablecimiento incluye /restablecer?token=… y la vigencia de 30 minutos", () => {
		const message = resetEmail({ baseUrl: "https://bienestar.test", token: "R".repeat(43), fullName: "Ana Prueba" });
		expect(message.bodyText).toContain(`https://bienestar.test/restablecer?token=${"R".repeat(43)}`);
		expect(message.bodyText).toContain("30 minutos");
		expect(message.containsLink).toBe(true);
	});

	it("ninguna plantilla contiene una contraseña (FR-035)", () => {
		const bodies = [
			activationEmail({ baseUrl: "x", token: "t", fullName: "n" }).bodyText,
			resetEmail({ baseUrl: "x", token: "t", fullName: "n" }).bodyText,
		];
		for (const body of bodies) {
			expect(body).not.toMatch(/Demo2026|Prueba2026/);
		}
	});
});
