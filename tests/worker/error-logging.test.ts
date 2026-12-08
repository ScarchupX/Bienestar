/** Los registros técnicos no contienen datos clínicos (research R5, FR-035). */
import { env } from "cloudflare:workers";
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/worker/app";
import { getDb } from "../../src/worker/db/client";

const MARKER = "SINTOMA-MARCADOR-123";

describe("registro de errores", () => {
	afterEach(() => vi.restoreAllMocks());

	it("no escribe la sentencia ni los parámetros de una consulta fallida", async () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		const app = createApp();
		app.route(
			"/",
			new Hono<{ Bindings: typeof env }>().get("/boom", async (c) => {
				await getDb(c.env).all(sql`SELECT * FROM tabla_que_no_existe WHERE x = ${MARKER}`);
				return c.text("");
			}),
		);
		const response = await app.request("/api/v1/boom", {}, env);
		const written = log.mock.calls.flat().map(String).join(" ");

		expect(response.status).toBe(500);
		expect(await response.text()).not.toContain(MARKER);
		expect(written).toContain("Error no previsto:");
		expect(written).toMatch(/no such table/);
		expect(written).not.toContain(MARKER);
		expect(written).not.toMatch(/SELECT|params:/);
	});
});
