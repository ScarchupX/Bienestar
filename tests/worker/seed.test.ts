import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import seedSql from "../../seed/seed.sql?raw";
import { DEMO_PASSWORDS } from "../../seed/seed-data";
import { verifyPassword } from "../../src/worker/services/password";

async function applySeed() {
	const statements = seedSql
		.split("\n")
		.filter((line) => line.startsWith("INSERT"))
		.map((line) => env.DB.prepare(line));
	await env.DB.batch(statements);
}

describe("seed/seed.sql (R16)", () => {
	it("se aplica dos veces sin errores (INSERT idempotentes) y deja 15 usuarios activados", async () => {
		await applySeed();
		await applySeed();
		const row = await env.DB.prepare(
			"SELECT COUNT(*) AS total, SUM(activated_at IS NOT NULL) AS activated FROM usuario WHERE email LIKE '%.demo@unsch.edu.pe'",
		).first<{ total: number; activated: number }>();
		expect(row).toEqual({ total: 15, activated: 15 });
		const bookable = await env.DB.prepare("SELECT COUNT(*) AS n FROM especialidad WHERE bookable = 1").first<{ n: number }>();
		expect(bookable?.n).toBe(4);
	});

	it("las contraseñas demo verifican con el mismo algoritmo que el login", async () => {
		await applySeed();
		for (const [email, password] of [
			["admin.demo@unsch.edu.pe", DEMO_PASSWORDS.admin],
			["medico.general.demo@unsch.edu.pe", DEMO_PASSWORDS.doctor],
			["estudiante1.demo@unsch.edu.pe", DEMO_PASSWORDS.student],
		] as const) {
			const user = await env.DB.prepare(
				"SELECT password_hash AS hash, password_salt AS salt, password_iterations AS iterations FROM usuario WHERE email = ?",
			)
				.bind(email)
				.first<{ hash: string; salt: string; iterations: number }>();
			expect(await verifyPassword(password, user!)).toBe(true);
		}
	});
});
