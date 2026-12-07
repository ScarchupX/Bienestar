import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { apiFetch, createTestUser, json } from "./helpers";

type ErrorBody = { error: { code: string; retryAfterSeconds?: number } };

async function fail(email: string) {
	return apiFetch("/auth/login", { body: { email, password: "Incorrecta1" } });
}

async function counters(id: string) {
	return env.DB.prepare("SELECT failed_login_count, locked_until FROM usuario WHERE id = ?")
		.bind(id)
		.first<{ failed_login_count: number; locked_until: number | null }>();
}

describe("Bloqueo por intentos fallidos (FR-004, research R5)", () => {
	it("el 5.º fallo consecutivo bloquea 15 minutos y registra ACCOUNT_LOCKED", async () => {
		const user = await createTestUser();
		for (let i = 0; i < 4; i++) expect((await fail(user.email)).status).toBe(401);
		const fifth = await fail(user.email);
		expect(fifth.status).toBe(423);
		const body = await json<ErrorBody>(fifth);
		expect(body.error.code).toBe("ACCOUNT_LOCKED");
		expect(body.error.retryAfterSeconds).toBeGreaterThan(890);
		expect(body.error.retryAfterSeconds).toBeLessThanOrEqual(900);
		const locked = await env.DB.prepare("SELECT COUNT(*) AS n FROM evento_seguridad WHERE type = 'ACCOUNT_LOCKED' AND target_usuario_id = ?")
			.bind(user.id)
			.first<{ n: number }>();
		expect(locked?.n).toBe(1);
	});

	it("durante el bloqueo la contraseña correcta también recibe 423", async () => {
		const user = await createTestUser();
		for (let i = 0; i < 5; i++) await fail(user.email);
		const response = await apiFetch("/auth/login", { body: { email: user.email, password: user.password } });
		expect(response.status).toBe(423);
		expect((await json<ErrorBody>(response)).error.retryAfterSeconds).toBeGreaterThan(0);
	});

	it("al vencer el bloqueo se puede ingresar y el contador se reinicia", async () => {
		const user = await createTestUser();
		for (let i = 0; i < 5; i++) await fail(user.email);
		await env.DB.prepare("UPDATE usuario SET locked_until = ? WHERE id = ?").bind(Date.now() - 1000, user.id).run();
		const response = await apiFetch("/auth/login", { body: { email: user.email, password: user.password } });
		expect(response.status).toBe(200);
		expect(await counters(user.id)).toEqual({ failed_login_count: 0, locked_until: null });
	});

	it("tras vencer el bloqueo, un fallo más no vuelve a bloquear", async () => {
		const user = await createTestUser();
		for (let i = 0; i < 5; i++) await fail(user.email);
		await env.DB.prepare("UPDATE usuario SET locked_until = ? WHERE id = ?").bind(Date.now() - 1000, user.id).run();
		expect((await fail(user.email)).status).toBe(401);
		expect((await counters(user.id))?.failed_login_count).toBe(1);
	});

	it("un ingreso correcto reinicia el contador", async () => {
		const user = await createTestUser();
		for (let i = 0; i < 3; i++) await fail(user.email);
		expect((await apiFetch("/auth/login", { body: { email: user.email, password: user.password } })).status).toBe(200);
		expect((await counters(user.id))?.failed_login_count).toBe(0);
		for (let i = 0; i < 4; i++) expect((await fail(user.email)).status).toBe(401);
	});

	it("el contador no caduca: 4 fallos antiguos y 1 más bloquean la cuenta (CHK001)", async () => {
		const user = await createTestUser();
		await env.DB.prepare("UPDATE usuario SET failed_login_count = 4, updated_at = ? WHERE id = ?")
			.bind(Date.now() - 6 * 60 * 60 * 1000, user.id)
			.run();
		expect((await fail(user.email)).status).toBe(423);
	});
});
