import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { apiFetch, createTestUser } from "./helpers";

describe("Recuperación de contraseña de punta a punta (FR-021 a FR-024)", () => {
	it("solicitar → leer el enlace de la bandeja → fijar → ingresar; el enlace no se reutiliza y el bloqueo se levanta", async () => {
		const user = await createTestUser();
		for (let i = 0; i < 5; i++) await apiFetch("/auth/login", { body: { email: user.email, password: "Incorrecta1" } });
		expect((await apiFetch("/auth/login", { body: { email: user.email, password: user.password } })).status).toBe(423);

		await apiFetch("/auth/password-reset", { body: { email: user.email } });
		const mail = await env.DB.prepare("SELECT body_text FROM correo_simulado WHERE usuario_id = ? ORDER BY created_at DESC")
			.bind(user.id)
			.first<{ body_text: string }>();
		const token = /\/restablecer\?token=([A-Za-z0-9_-]{43})/.exec(mail!.body_text)?.[1];
		expect(token).toBeDefined();

		const body = { token, password: "Recuperada2026", passwordConfirmation: "Recuperada2026" };
		expect((await apiFetch("/auth/set-password", { body })).status).toBe(204);
		expect((await apiFetch("/auth/login", { body: { email: user.email, password: "Recuperada2026" } })).status).toBe(200);
		expect((await apiFetch("/auth/login", { body: { email: user.email, password: user.password } })).status).toBe(401);
		const reuse = await apiFetch("/auth/set-password", { body });
		expect(reuse.status).toBe(410);
	});
});
