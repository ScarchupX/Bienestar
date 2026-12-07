import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { apiFetch, createTestUser, json, loginAs, seedCatalogs } from "./helpers";

const TOTAL = 15_000;
let admin: string;

beforeAll(async () => {
	await seedCatalogs();
	admin = await loginAs(await createTestUser({ role: "admin" }));
	// 15 000 estudiantes generados en SQL (más rápido que 15 000 INSERT desde JS).
	await env.DB.prepare(
		`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${TOTAL})
		 INSERT INTO usuario (id, email, role, status, first_names, last_names, dni, search_text, created_at, updated_at)
		 SELECT 'perf-' || i, 'perf' || i || '@unsch.edu.pe', 'student', 'active', 'Nombre ' || i, 'Apellido' || (i % 500) || ' Carga',
		        printf('9%07d', i), 'apellido' || (i % 500) || ' carga nombre ' || i, 0, 0 FROM n`,
	).run();
	await env.DB.prepare(
		`INSERT INTO estudiante (usuario_id, student_code, escuela_profesional_id)
		 SELECT id, printf('8%07d', CAST(substr(id, 6) AS INTEGER)), 'esc-sistemas' FROM usuario WHERE id LIKE 'perf-%'`,
	).run();
}, 120_000);

describe("Búsqueda con 15 000 usuarios (SC-007, R12)", () => {
	it.each([
		["sin filtro, página 1", ""],
		["por apellido", "q=apellido42&page=2"],
		["por DNI", "q=9000123"],
		["por código", "q=8001"],
		["pestaña estudiantes, página 1 000", "role=student&page=1000"],
	])("%s responde en menos de 1 s", async (_case, query) => {
		const start = performance.now();
		const response = await apiFetch(`/admin/users?${query}`, { cookie: admin });
		const elapsed = performance.now() - start;
		expect(response.status).toBe(200);
		const body = await json<{ counts: { all: number } }>(response);
		expect(body.counts.all).toBeGreaterThan(0);
		expect(elapsed).toBeLessThan(1000);
	});
});
