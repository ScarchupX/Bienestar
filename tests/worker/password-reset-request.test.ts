import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { apiFetch, createTestUser, json } from "./helpers";

const NEUTRAL = "Si el correo está registrado, recibirá un enlace para restablecer su contraseña.";

async function request(email: string) {
	const response = await apiFetch("/auth/password-reset", { body: { email } });
	expect(response.status).toBe(202);
	expect(await json(response)).toEqual({ message: NEUTRAL });
}

async function linksOf(userId: string) {
	return (
		await env.DB.prepare(
			"SELECT type, expires_at - created_at AS ttl, superseded_at FROM enlace_acceso WHERE usuario_id = ? ORDER BY created_at, rowid",
		)
			.bind(userId)
			.all<{ type: string; ttl: number; superseded_at: number | null }>()
	).results;
}

async function mailsOf(userId: string) {
	const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM correo_simulado WHERE usuario_id = ?").bind(userId).first<{ n: number }>();
	return row?.n ?? 0;
}

describe("POST /auth/password-reset (FR-021, R5)", () => {
	it("siempre 202 con el mensaje neutro, exista o no la cuenta", async () => {
		await request("no.existe@unsch.edu.pe");
		await request("alguien@gmail.com");
	});

	it("correo con formato inválido → 400", async () => {
		expect((await apiFetch("/auth/password-reset", { body: { email: "no-es-correo" } })).status).toBe(400);
	});

	it("cuenta activa y activada → enlace reset de 30 min, correo y evento", async () => {
		const user = await createTestUser();
		await request(user.email.toUpperCase());
		expect(await linksOf(user.id)).toEqual([{ type: "reset", ttl: 30 * 60 * 1000, superseded_at: null }]);
		expect(await mailsOf(user.id)).toBe(1);
		const event = await env.DB.prepare(
			"SELECT COUNT(*) AS n FROM evento_seguridad WHERE type = 'PASSWORD_RESET_REQUESTED' AND target_usuario_id = ?",
		)
			.bind(user.id)
			.first<{ n: number }>();
		expect(event?.n).toBe(1);
	});

	it("activación pendiente → enlace de activación", async () => {
		const user = await createTestUser({ activated: false });
		await request(user.email);
		expect((await linksOf(user.id)).map((link) => link.type)).toEqual(["activation"]);
	});

	it.each(["suspended", "inactive"] as const)("cuenta %s → no envía nada", async (status) => {
		const user = await createTestUser({ status });
		await request(user.email);
		expect(await linksOf(user.id)).toEqual([]);
		expect(await mailsOf(user.id)).toBe(0);
	});

	it("una solicitud nueva reemplaza la anterior y la 4.ª en una hora no genera correo", async () => {
		const user = await createTestUser();
		for (let i = 0; i < 4; i++) await request(user.email);
		const links = await linksOf(user.id);
		expect(links).toHaveLength(3);
		expect(links.filter((link) => link.superseded_at === null)).toHaveLength(1);
		expect(await mailsOf(user.id)).toBe(3);
	});
});
