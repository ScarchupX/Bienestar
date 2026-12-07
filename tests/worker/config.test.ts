import { describe, expect, it } from "vitest";
import app from "../../src/worker/index";
import { getConfig } from "../../src/worker/env";

const fakeDb = {} as D1Database;

describe("configuración de entornos (FR-008, FR-036a, research R15)", () => {
	it("acepta local, demo y production", () => {
		expect(getConfig({ DB: fakeDb, APP_ENV: "local", DEMO_MODE: "true" })).toEqual({ appEnv: "local", demoMode: true });
		expect(getConfig({ DB: fakeDb, APP_ENV: "demo", DEMO_MODE: "true" })).toEqual({ appEnv: "demo", demoMode: true });
		expect(getConfig({ DB: fakeDb, APP_ENV: "production", DEMO_MODE: "false" })).toEqual({
			appEnv: "production",
			demoMode: false,
		});
	});

	it("rechaza APP_ENV desconocido", () => {
		expect(() => getConfig({ DB: fakeDb, APP_ENV: "staging", DEMO_MODE: "false" })).toThrow();
	});

	it("rechaza production con DEMO_MODE=true", () => {
		expect(() => getConfig({ DB: fakeDb, APP_ENV: "production", DEMO_MODE: "true" })).toThrow();
	});

	it("con production + DEMO_MODE=true toda petición a la API responde 500 sin publicar credenciales", async () => {
		const badEnv = { DB: fakeDb, APP_ENV: "production", DEMO_MODE: "true" };
		for (const path of ["/api/v1/demo/accounts", "/api/v1/health", "/api/v1/auth/session"]) {
			const response = await app.request(path, {}, badEnv);
			expect(response.status).toBe(500);
			const body = await response.text();
			expect(body).toContain("INTERNAL_ERROR");
			expect(body).not.toMatch(/Demo2026|demo@unsch/);
		}
	});
});
