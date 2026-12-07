import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { apiFetch, createTestUser, json } from "./helpers";

type ErrorBody = { error: { code: string; message: string } };

async function events(type: string, userId: string | null) {
	const query = userId
		? env.DB.prepare("SELECT * FROM evento_seguridad WHERE type = ? AND target_usuario_id = ?").bind(type, userId)
		: env.DB.prepare("SELECT * FROM evento_seguridad WHERE type = ? AND target_usuario_id IS NULL").bind(type);
	return (await query.all<{ detail: string | null; target_usuario_id: string | null }>()).results;
}

describe("POST /auth/login (FR-001 a FR-005)", () => {
	it("éxito → 200 con user y homePath, cookie segura y evento LOGIN_SUCCEEDED", async () => {
		const user = await createTestUser({ role: "student", firstNames: "Diego Ángel", lastNames: "Quispe Huamán" });
		const response = await apiFetch("/auth/login", { body: { email: user.email, password: user.password } });
		expect(response.status).toBe(200);
		const body = await json<{ user: Record<string, unknown>; homePath: string }>(response);
		expect(body.homePath).toBe("/inicio");
		expect(body.user).toMatchObject({
			id: user.id,
			email: user.email,
			role: "student",
			roleLabel: "Estudiante",
			firstNames: "Diego Ángel",
			lastNames: "Quispe Huamán",
			initials: "QH",
			subtitle: "Ingeniería de Sistemas",
		});
		const cookie = response.headers.get("Set-Cookie") ?? "";
		expect(cookie).toMatch(/^__Host-bienestar_session=[A-Za-z0-9_-]{43};/);
		for (const attribute of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"]) expect(cookie).toContain(attribute);
		expect(await events("LOGIN_SUCCEEDED", user.id)).toHaveLength(1);
	});

	it("normaliza el correo (mayúsculas y espacios)", async () => {
		const user = await createTestUser();
		const response = await apiFetch("/auth/login", {
			body: { email: `  ${user.email.toUpperCase()}  `, password: user.password },
		});
		expect(response.status).toBe(200);
	});

	it.each([
		["correo inexistente", async () => ({ email: "no.existe@unsch.edu.pe", password: "Prueba2026" })],
		["correo de otro dominio", async () => ({ email: "alguien@gmail.com", password: "Prueba2026" })],
		["contraseña incorrecta", async () => ({ email: (await createTestUser()).email, password: "Incorrecta1" })],
		["activación pendiente", async () => ({ email: (await createTestUser({ activated: false })).email, password: "Prueba2026" })],
	])("%s → 401 INVALID_CREDENTIALS con el mismo mensaje", async (_case, input) => {
		const response = await apiFetch("/auth/login", { body: await input() });
		expect(response.status).toBe(401);
		expect((await json<ErrorBody>(response)).error).toEqual({
			code: "INVALID_CREDENTIALS",
			message: "Correo electrónico o contraseña incorrectos",
		});
		expect(response.headers.get("Set-Cookie")).toBeNull();
	});

	it("correo inexistente → LOGIN_FAILED sin target y sin el correo", async () => {
		await apiFetch("/auth/login", { body: { email: "fantasma.registro@unsch.edu.pe", password: "Prueba2026" } });
		const rows = await events("LOGIN_FAILED", null);
		expect(rows.length).toBeGreaterThan(0);
		for (const row of rows) {
			expect(JSON.parse(row.detail!)).toEqual({ reason: "unknown_account" });
			expect(row.detail).not.toContain("fantasma");
		}
	});

	it("contraseña incorrecta → LOGIN_FAILED con reason wrong_password", async () => {
		const user = await createTestUser();
		await apiFetch("/auth/login", { body: { email: user.email, password: "Incorrecta1" } });
		const [row] = await events("LOGIN_FAILED", user.id);
		expect(JSON.parse(row!.detail!)).toEqual({ reason: "wrong_password" });
	});

	it.each([
		["suspended", "ACCOUNT_SUSPENDED"],
		["inactive", "ACCOUNT_INACTIVE"],
	] as const)("cuenta %s con contraseña correcta → 403 %s", async (status, code) => {
		const user = await createTestUser({ status });
		const response = await apiFetch("/auth/login", { body: { email: user.email, password: user.password } });
		expect(response.status).toBe(403);
		expect((await json<ErrorBody>(response)).error.code).toBe(code);
		expect(response.headers.get("Set-Cookie")).toBeNull();
	});

	it("cuenta suspendida con contraseña incorrecta → 401 (no revela el estado)", async () => {
		const user = await createTestUser({ status: "suspended" });
		const response = await apiFetch("/auth/login", { body: { email: user.email, password: "Incorrecta1" } });
		expect(response.status).toBe(401);
	});

	it("sin perfil del rol y contraseña correcta → 403 ACCOUNT_WITHOUT_ROLE (FR-003, CHK016)", async () => {
		const user = await createTestUser({ role: "doctor", withProfile: false });
		const response = await apiFetch("/auth/login", { body: { email: user.email, password: user.password } });
		expect(response.status).toBe(403);
		expect((await json<ErrorBody>(response)).error.code).toBe("ACCOUNT_WITHOUT_ROLE");
	});

	it("cuerpo inválido → 400 VALIDATION_ERROR", async () => {
		const response = await apiFetch("/auth/login", { body: { email: "" } });
		expect(response.status).toBe(400);
		expect((await json<ErrorBody>(response)).error.code).toBe("VALIDATION_ERROR");
	});
});
