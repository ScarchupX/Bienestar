import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { apiFetch, createTestUser, loginAs } from "./helpers";

/** SC-011, FR-035: ninguna contraseña en claro en respuestas, correos ni eventos. */
describe("Sin contraseñas en texto legible", () => {
	it("login, cambio y restablecimiento no exponen contraseñas", async () => {
		const original = "Original2026";
		const changed = "Cambiada2026";
		const reset = "Restablecida2026";
		const user = await createTestUser({ password: original });
		const bodies: string[] = [];
		const record = async (response: Response) => {
			bodies.push(await response.clone().text());
			return response;
		};

		await record(await apiFetch("/auth/login", { body: { email: user.email, password: "Incorrecta99" } }));
		const login = await record(await apiFetch("/auth/login", { body: { email: user.email, password: original } }));
		const cookie = (login.headers.get("Set-Cookie") ?? "").split(";")[0]!;
		await record(await apiFetch("/auth/session", { cookie }));
		await record(await apiFetch("/me/profile", { cookie }));
		await record(
			await apiFetch("/me/password", {
				cookie,
				body: { currentPassword: original, newPassword: changed, newPasswordConfirmation: changed },
			}),
		);
		await record(await apiFetch("/auth/password-reset", { body: { email: user.email } }));
		const mail = await env.DB.prepare("SELECT body_text FROM correo_simulado WHERE usuario_id = ? ORDER BY created_at DESC")
			.bind(user.id)
			.first<{ body_text: string }>();
		const token = /token=([A-Za-z0-9_-]{43})/.exec(mail!.body_text)![1];
		await record(await apiFetch("/auth/set-password", { body: { token, password: reset, passwordConfirmation: reset } }));
		const adminCookie = await loginAs(await createTestUser({ role: "admin" }));
		await record(await apiFetch(`/admin/users/${user.id}`, { cookie: adminCookie }));
		await record(await apiFetch(`/admin/users/${user.id}/security-events`, { cookie: adminCookie }));

		const mails = await env.DB.prepare("SELECT subject, body_text FROM correo_simulado").all<{ subject: string; body_text: string }>();
		const events = await env.DB.prepare("SELECT detail FROM evento_seguridad WHERE detail IS NOT NULL").all<{ detail: string }>();
		const haystack = [...bodies, ...mails.results.flatMap((m) => [m.subject, m.body_text]), ...events.results.map((e) => e.detail)].join("\n");

		for (const secret of [original, changed, reset, "Incorrecta99"]) expect(haystack).not.toContain(secret);
		expect(haystack).not.toMatch(/password_hash|passwordHash|password_salt/);
	});
});
