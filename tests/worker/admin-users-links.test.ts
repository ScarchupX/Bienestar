import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { apiFetch, createTestUser, json, loginAs } from "./helpers";

let admin: string;

beforeAll(async () => {
	admin = await loginAs(await createTestUser({ role: "admin" }));
});

async function links(userId: string, type: string) {
	return (
		await env.DB.prepare("SELECT expires_at - created_at AS ttl, superseded_at FROM enlace_acceso WHERE usuario_id = ? AND type = ? ORDER BY created_at")
			.bind(userId, type)
			.all<{ ttl: number; superseded_at: number | null }>()
	).results;
}

describe("Enlaces enviados por el administrador (FR-027, FR-032)", () => {
	it("reenviar activación reemplaza el enlace anterior y responde 202 sin token", async () => {
		const user = await createTestUser({ activated: false });
		const first = await apiFetch(`/admin/users/${user.id}/activation-link`, { method: "POST", cookie: admin });
		expect(first.status).toBe(202);
		const second = await apiFetch(`/admin/users/${user.id}/activation-link`, { method: "POST", cookie: admin });
		expect(second.status).toBe(202);
		expect(await second.text()).not.toMatch(/token|password/i);
		const rows = await links(user.id, "activation");
		expect(rows).toHaveLength(2);
		expect(rows[0]?.superseded_at).toEqual(expect.any(Number));
		expect(rows[1]?.superseded_at).toBeNull();
		const mails = await env.DB.prepare("SELECT COUNT(*) AS n FROM correo_simulado WHERE usuario_id = ?").bind(user.id).first<{ n: number }>();
		expect(mails?.n).toBe(2);
	});

	it("activación de un usuario ya activado → 409 ALREADY_ACTIVATED", async () => {
		const user = await createTestUser();
		const response = await apiFetch(`/admin/users/${user.id}/activation-link`, { method: "POST", cookie: admin });
		expect(response.status).toBe(409);
		expect((await json<{ error: { code: string } }>(response)).error.code).toBe("ALREADY_ACTIVATED");
	});

	it("enlace de restablecimiento de 30 min, 202 y evento RESET_LINK_SENT_BY_ADMIN", async () => {
		const user = await createTestUser();
		const response = await apiFetch(`/admin/users/${user.id}/reset-link`, { method: "POST", cookie: admin });
		expect(response.status).toBe(202);
		expect(await response.text()).not.toMatch(/token|password/i);
		expect((await links(user.id, "reset"))[0]?.ttl).toBe(30 * 60 * 1000);
		const event = await env.DB.prepare("SELECT COUNT(*) AS n FROM evento_seguridad WHERE type = 'RESET_LINK_SENT_BY_ADMIN' AND target_usuario_id = ?")
			.bind(user.id)
			.first<{ n: number }>();
		expect(event?.n).toBe(1);
	});

	it("usuario inexistente → 404", async () => {
		const id = crypto.randomUUID();
		expect((await apiFetch(`/admin/users/${id}/activation-link`, { method: "POST", cookie: admin })).status).toBe(404);
		expect((await apiFetch(`/admin/users/${id}/reset-link`, { method: "POST", cookie: admin })).status).toBe(404);
	});
});
