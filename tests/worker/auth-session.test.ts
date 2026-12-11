import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { apiFetch, createTestUser, json, loginAs } from "./helpers";

describe("GET /auth/session y POST /auth/logout (FR-006, FR-007)", () => {
	it("sesión válida → 200 con user y homePath; sin cookie → 401", async () => {
		const user = await createTestUser({ role: "admin" });
		const cookie = await loginAs(user);
		const response = await apiFetch("/auth/session", { cookie });
		expect(response.status).toBe(200);
		const body = await json<{ user: { id: string; roleLabel: string; subtitle: string }; homePath: string }>(response);
		expect(body.user.id).toBe(user.id);
		expect(body.user.roleLabel).toBe("Administrador");
		expect(body.user.subtitle).toBe("Jefe de la DBU");
		expect(body.homePath).toBe("/admin");
		expect((await apiFetch("/auth/session")).status).toBe(401);
	});

	it.each(["student", "doctor"] as const)("el inicio del rol %s sigue siendo /inicio", async (role) => {
		const cookie = await loginAs(await createTestUser({ role }));
		const body = await json<{ homePath: string }>(await apiFetch("/auth/session", { cookie }));
		expect(body.homePath).toBe("/inicio");
	});

	it("logout → 204, revoca la sesión, borra la cookie y registra LOGOUT; el token ya no sirve", async () => {
		const user = await createTestUser();
		const cookie = await loginAs(user);
		const response = await apiFetch("/auth/logout", { method: "POST", cookie });
		expect(response.status).toBe(204);
		expect(response.headers.get("Set-Cookie")).toContain("Max-Age=0");
		const session = await env.DB.prepare("SELECT revoked_reason FROM sesion WHERE usuario_id = ?")
			.bind(user.id)
			.first<{ revoked_reason: string }>();
		expect(session?.revoked_reason).toBe("logout");
		const logout = await env.DB.prepare("SELECT COUNT(*) AS n FROM evento_seguridad WHERE type = 'LOGOUT' AND target_usuario_id = ?")
			.bind(user.id)
			.first<{ n: number }>();
		expect(logout?.n).toBe(1);
		expect((await apiFetch("/auth/session", { cookie })).status).toBe(401);
		expect((await apiFetch("/auth/logout", { method: "POST", cookie })).status).toBe(401);
	});

	it("una sesión inactiva más de 8 h → 401", async () => {
		const user = await createTestUser();
		const cookie = await loginAs(user);
		const old = Date.now() - 9 * 60 * 60 * 1000;
		await env.DB.prepare("UPDATE sesion SET last_activity_at = ?, expires_at = ? WHERE usuario_id = ?")
			.bind(old, old + 8 * 60 * 60 * 1000, user.id)
			.run();
		expect((await apiFetch("/auth/session", { cookie })).status).toBe(401);
	});

	it("dos sesiones del mismo usuario son válidas a la vez y cerrar una no afecta a la otra", async () => {
		const user = await createTestUser();
		const first = await loginAs(user);
		const second = await loginAs(user);
		expect(first).not.toBe(second);
		expect((await apiFetch("/auth/session", { cookie: first })).status).toBe(200);
		expect((await apiFetch("/auth/session", { cookie: second })).status).toBe(200);
		await apiFetch("/auth/logout", { method: "POST", cookie: first });
		expect((await apiFetch("/auth/session", { cookie: first })).status).toBe(401);
		expect((await apiFetch("/auth/session", { cookie: second })).status).toBe(200);
	});
});
