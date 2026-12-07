import { describe, expect, it } from "vitest";
import { PBKDF2_ITERATIONS, hashDummy, hashPassword, needsRehash, verifyPassword } from "../../src/worker/services/password";

function base64Length(bytes: number) {
	return Math.ceil(bytes / 3) * 4;
}

describe("hash de contraseñas PBKDF2-SHA256 (research R2, constitución IV)", () => {
	it("usa 3 000 iteraciones, sal de 16 bytes y clave de 32 bytes", async () => {
		expect(PBKDF2_ITERATIONS).toBe(3000);
		const stored = await hashPassword("Bienestar2026");
		expect(stored.iterations).toBe(3000);
		expect(stored.salt).toHaveLength(base64Length(16));
		expect(stored.hash).toHaveLength(base64Length(32));
	});

	it("la sal es distinta en cada llamada", async () => {
		const a = await hashPassword("Bienestar2026");
		const b = await hashPassword("Bienestar2026");
		expect(a.salt).not.toBe(b.salt);
		expect(a.hash).not.toBe(b.hash);
	});

	it("verifyPassword acepta la correcta y rechaza la incorrecta", async () => {
		const stored = await hashPassword("Bienestar2026");
		expect(await verifyPassword("Bienestar2026", stored)).toBe(true);
		expect(await verifyPassword("Bienestar2027", stored)).toBe(false);
		expect(await verifyPassword("", stored)).toBe(false);
	});

	it("needsRehash es verdadero si las iteraciones guardadas difieren de la constante", () => {
		expect(needsRehash({ iterations: PBKDF2_ITERATIONS })).toBe(false);
		expect(needsRehash({ iterations: 1000 })).toBe(true);
	});

	it("hashDummy consume una derivación completa sin lanzar errores", async () => {
		await expect(hashDummy("cualquier-cosa")).resolves.toBeUndefined();
	});
});
