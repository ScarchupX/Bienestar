import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { apiFetch, createTestUser, json, loginAs } from "./helpers";

type ErrorBody = { error: { code: string; fields: Record<string, string> } };

describe("POST /me/password (FR-017, FR-018)", () => {
	it("contraseña actual incorrecta → 400 CURRENT_PASSWORD_INCORRECT con fields.currentPassword", async () => {
		const user = await createTestUser();
		const response = await apiFetch("/me/password", {
			cookie: await loginAs(user),
			body: { currentPassword: "Equivocada1", newPassword: "NuevaClave2026", newPasswordConfirmation: "NuevaClave2026" },
		});
		expect(response.status).toBe(400);
		const { error } = await json<ErrorBody>(response);
		expect(error.code).toBe("CURRENT_PASSWORD_INCORRECT");
		expect(error.fields.currentPassword).toBe("La contraseña actual no es correcta.");
	});

	it.each([
		["no cumple la política", { newPassword: "corta", newPasswordConfirmation: "corta" }, "newPassword"],
		["igual a la actual", { newPassword: "Prueba2026", newPasswordConfirmation: "Prueba2026" }, "newPassword"],
		["confirmación distinta", { newPassword: "NuevaClave2026", newPasswordConfirmation: "NuevaClave2027" }, "newPasswordConfirmation"],
	])("nueva contraseña que %s → 400", async (_case, body, field) => {
		const user = await createTestUser();
		const response = await apiFetch("/me/password", { cookie: await loginAs(user), body: { currentPassword: user.password, ...body } });
		expect(response.status).toBe(400);
		expect((await json<ErrorBody>(response)).error.fields).toHaveProperty(field);
	});

	it("éxito → 204, revoca las demás sesiones, mantiene la actual y registra PASSWORD_CHANGED", async () => {
		const user = await createTestUser();
		const other = await loginAs(user);
		const current = await loginAs(user);
		const before = await env.DB.prepare("SELECT password_changed_at FROM usuario WHERE id = ?").bind(user.id).first<{ password_changed_at: number }>();
		const response = await apiFetch("/me/password", {
			cookie: current,
			body: { currentPassword: user.password, newPassword: "NuevaClave2026", newPasswordConfirmation: "NuevaClave2026" },
		});
		expect(response.status).toBe(204);
		expect((await apiFetch("/auth/session", { cookie: current })).status).toBe(200);
		expect((await apiFetch("/auth/session", { cookie: other })).status).toBe(401);
		const revoked = await env.DB.prepare("SELECT COUNT(*) AS n FROM sesion WHERE usuario_id = ? AND revoked_reason = 'password_changed'")
			.bind(user.id)
			.first<{ n: number }>();
		expect(revoked?.n).toBe(1);
		const after = await env.DB.prepare("SELECT password_changed_at FROM usuario WHERE id = ?").bind(user.id).first<{ password_changed_at: number }>();
		expect(after!.password_changed_at).toBeGreaterThanOrEqual(before!.password_changed_at);
		const event = await env.DB.prepare("SELECT COUNT(*) AS n FROM evento_seguridad WHERE type = 'PASSWORD_CHANGED' AND target_usuario_id = ?")
			.bind(user.id)
			.first<{ n: number }>();
		expect(event?.n).toBe(1);
		expect((await apiFetch("/auth/login", { body: { email: user.email, password: "NuevaClave2026" } })).status).toBe(200);
	});
});
