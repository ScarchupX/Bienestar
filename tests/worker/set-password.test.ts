import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { issueLink } from "../../src/worker/services/links";
import { createSession, validateSession } from "../../src/worker/services/sessions";
import { verifyPassword } from "../../src/worker/services/password";
import { apiFetch, createTestUser, json } from "./helpers";

const db = getDb(env);

async function userRow(id: string) {
	return env.DB.prepare("SELECT * FROM usuario WHERE id = ?").bind(id).first<Record<string, number | string | null>>();
}

describe("POST /auth/links/verify y POST /auth/set-password (FR-022, FR-024, FR-027)", () => {
	it("verificar un enlace válido → 200 con type, email y expiresAt, sin consumirlo", async () => {
		const user = await createTestUser({ activated: false });
		const { token, link } = await issueLink(db, user.id, "activation", { now: Date.now() });
		const response = await apiFetch("/auth/links/verify", { body: { token } });
		expect(response.status).toBe(200);
		expect(await json(response)).toEqual({ type: "activation", email: user.email, expiresAt: link.expiresAt });
		expect((await apiFetch("/auth/links/verify", { body: { token } })).status).toBe(200);
	});

	it("verificar un enlace inválido → 410 LINK_INVALID", async () => {
		const response = await apiFetch("/auth/links/verify", { body: { token: "q".repeat(43) } });
		expect(response.status).toBe(410);
		expect((await json<{ error: { code: string } }>(response)).error.code).toBe("LINK_INVALID");
	});

	it("con un enlace de activación fija la contraseña y activated_at, y registra el evento", async () => {
		const user = await createTestUser({ activated: false });
		const { token } = await issueLink(db, user.id, "activation", { now: Date.now() });
		const response = await apiFetch("/auth/set-password", {
			body: { token, password: "NuevaClave2026", passwordConfirmation: "NuevaClave2026" },
		});
		expect(response.status).toBe(204);
		const row = await userRow(user.id);
		expect(row?.activated_at).toEqual(expect.any(Number));
		expect(row?.password_changed_at).toEqual(expect.any(Number));
		expect(
			await verifyPassword("NuevaClave2026", {
				hash: String(row?.password_hash),
				salt: String(row?.password_salt),
				iterations: Number(row?.password_iterations),
			}),
		).toBe(true);
		const event = await env.DB.prepare(
			"SELECT detail FROM evento_seguridad WHERE type = 'PASSWORD_SET_VIA_LINK' AND target_usuario_id = ?",
		)
			.bind(user.id)
			.first<{ detail: string }>();
		expect(JSON.parse(event!.detail)).toEqual({ linkType: "activation" });
	});

	it("con un enlace de restablecimiento cambia la contraseña, levanta el bloqueo y revoca todas las sesiones", async () => {
		const user = await createTestUser();
		await env.DB.prepare("UPDATE usuario SET failed_login_count = 5, locked_until = ? WHERE id = ?")
			.bind(Date.now() + 10 * 60 * 1000, user.id)
			.run();
		const open = await createSession(db, user.id, Date.now());
		const { token, link } = await issueLink(db, user.id, "reset", { now: Date.now() });

		const response = await apiFetch("/auth/set-password", {
			body: { token, password: "OtraClave2026", passwordConfirmation: "OtraClave2026" },
		});
		expect(response.status).toBe(204);
		const row = await userRow(user.id);
		expect(row?.failed_login_count).toBe(0);
		expect(row?.locked_until).toBeNull();
		expect(await validateSession(db, open.token, Date.now())).toBeNull();
		const session = await env.DB.prepare("SELECT revoked_reason FROM sesion WHERE id = ?").bind(open.session.id).first<{ revoked_reason: string }>();
		expect(session?.revoked_reason).toBe("password_reset");
		const used = await env.DB.prepare("SELECT used_at FROM enlace_acceso WHERE id = ?").bind(link.id).first<{ used_at: number }>();
		expect(used?.used_at).toEqual(expect.any(Number));
	});

	it("reutilizar el enlace → 410", async () => {
		const user = await createTestUser();
		const { token } = await issueLink(db, user.id, "reset", { now: Date.now() });
		const body = { token, password: "OtraClave2026", passwordConfirmation: "OtraClave2026" };
		expect((await apiFetch("/auth/set-password", { body })).status).toBe(204);
		expect((await apiFetch("/auth/set-password", { body })).status).toBe(410);
	});

	it("contraseña fuera de la política o confirmación distinta → 400 con fields", async () => {
		const user = await createTestUser();
		const { token } = await issueLink(db, user.id, "reset", { now: Date.now() });
		const weak = await apiFetch("/auth/set-password", { body: { token, password: "corta", passwordConfirmation: "corta" } });
		expect(weak.status).toBe(400);
		expect((await json<{ error: { fields: Record<string, string> } }>(weak)).error.fields.password).toBe(
			"La contraseña debe tener al menos 8 caracteres, con letras y números.",
		);
		const mismatch = await apiFetch("/auth/set-password", {
			body: { token, password: "OtraClave2026", passwordConfirmation: "OtraClave2027" },
		});
		expect(mismatch.status).toBe(400);
		expect((await json<{ error: { fields: Record<string, string> } }>(mismatch)).error.fields).toEqual({
			passwordConfirmation: "Las contraseñas no coinciden.",
		});
		// El enlace sigue vigente tras un intento inválido.
		expect((await apiFetch("/auth/links/verify", { body: { token } })).status).toBe(200);
	});
});
