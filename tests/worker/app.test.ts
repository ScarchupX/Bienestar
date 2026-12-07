import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createApp } from "../../src/worker/app";
import { validate } from "../../src/worker/validation";

const ORIGIN = "http://localhost";

function buildTestApp() {
	const app = createApp();
	app.get("/__boom", () => {
		throw new Error("detalle interno secreto");
	});
	app.post("/__echo", validate("json", z.object({ dni: z.string().regex(/^\d{8}$/, "El DNI debe tener 8 dígitos.") })), (c) =>
		c.json({ ok: true }),
	);
	return app;
}

describe("aplicación Hono: errores, CSRF y cabeceras (research R4, R11)", () => {
	const app = buildTestApp();

	it("ruta inexistente → 404 NOT_FOUND con el formato uniforme", async () => {
		const response = await app.request("/api/v1/no-existe", {}, env);
		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({
			error: { code: "NOT_FOUND", message: "No se encontró el recurso solicitado." },
		});
	});

	it("POST sin Origin o con un Origin ajeno → 403 CSRF_REJECTED", async () => {
		const init = { method: "POST", body: JSON.stringify({ dni: "12345678" }), headers: { "Content-Type": "application/json" } };
		const withoutOrigin = await app.request("/api/v1/__echo", init, env);
		expect(withoutOrigin.status).toBe(403);
		expect(((await withoutOrigin.json()) as { error: { code: string } }).error.code).toBe("CSRF_REJECTED");

		const foreign = await app.request(
			"/api/v1/__echo",
			{ ...init, headers: { ...init.headers, Origin: "https://malicioso.example" } },
			env,
		);
		expect(foreign.status).toBe(403);

		const sameOrigin = await app.request("/api/v1/__echo", { ...init, headers: { ...init.headers, Origin: ORIGIN } }, env);
		expect(sameOrigin.status).toBe(200);
	});

	it("error no previsto → 500 INTERNAL_ERROR sin detalles internos", async () => {
		const response = await app.request("/api/v1/__boom", {}, env);
		expect(response.status).toBe(500);
		const body = await response.text();
		expect(body).toContain("INTERNAL_ERROR");
		expect(body).not.toContain("secreto");
	});

	it("error de validación → 400 VALIDATION_ERROR con fields", async () => {
		const response = await app.request(
			"/api/v1/__echo",
			{ method: "POST", body: JSON.stringify({ dni: "123" }), headers: { "Content-Type": "application/json", Origin: ORIGIN } },
			env,
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({
			error: { code: "VALIDATION_ERROR", message: "Revisa los campos marcados.", fields: { dni: "El DNI debe tener 8 dígitos." } },
		});
	});

	it("JSON mal formado → 400 VALIDATION_ERROR", async () => {
		const response = await app.request(
			"/api/v1/__echo",
			{ method: "POST", body: "{", headers: { "Content-Type": "application/json", Origin: ORIGIN } },
			env,
		);
		expect(response.status).toBe(400);
	});

	it("las respuestas llevan CSP, HSTS, X-Frame-Options y Referrer-Policy", async () => {
		const response = await app.request("/api/v1/health", {}, env);
		expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
		expect(response.headers.get("Strict-Transport-Security")).toContain("max-age=");
		expect(response.headers.get("X-Frame-Options")).toBe("DENY");
		expect(response.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
		expect(response.headers.get("Cache-Control")).toBe("no-store");
	});

	it("GET /health → 200 sin sesión con status, version y environment (contrato getHealth)", async () => {
		const response = await app.request("/api/v1/health", {}, env);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ status: "ok", version: expect.any(String), environment: "local" });
	});
});
