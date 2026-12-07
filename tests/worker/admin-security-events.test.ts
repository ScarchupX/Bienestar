import { describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { recordEvent } from "../../src/worker/services/audit";
import { env } from "cloudflare:workers";
import { apiFetch, createTestUser, json, loginAs } from "./helpers";

describe("GET /admin/users/{id}/security-events (FR-034a)", () => {
	it("lista del más reciente al más antiguo, paginada de 10, con etiqueta, autor y detalle", async () => {
		const adminUser = await createTestUser({ role: "admin", firstNames: "Rosa", lastNames: "Autora Prueba" });
		const admin = await loginAs(adminUser);
		const user = await createTestUser();
		const db = getDb(env);
		const base = Date.now() - 100_000;
		for (let i = 0; i < 11; i++) {
			await recordEvent(db, "LOGIN_FAILED", { target: user.id, detail: { reason: "wrong_password" }, at: base + i });
		}
		await recordEvent(db, "USER_STATUS_CHANGED", {
			target: user.id,
			actor: adminUser.id,
			detail: { from: "active", to: "suspended", reason: "Uso indebido" },
			at: base + 50,
		});

		const first = await json<{ items: Record<string, unknown>[]; meta: { total: number; totalPages: number } }>(
			await apiFetch(`/admin/users/${user.id}/security-events`, { cookie: admin }),
		);
		expect(first.meta).toMatchObject({ total: 12, totalPages: 2 });
		expect(first.items).toHaveLength(10);
		expect(first.items[0]).toEqual({
			id: expect.any(String),
			type: "USER_STATUS_CHANGED",
			typeLabel: "Cambio de estado",
			occurredAt: base + 50,
			actor: { id: adminUser.id, fullName: "AUTORA PRUEBA, ROSA" },
			detail: "De Activo a Suspendido. Motivo: Uso indebido",
		});
		expect(first.items[1]).toMatchObject({ type: "LOGIN_FAILED", actor: null, detail: "Contraseña incorrecta" });
		const second = await json<{ items: unknown[] }>(await apiFetch(`/admin/users/${user.id}/security-events?page=2`, { cookie: admin }));
		expect(second.items).toHaveLength(2);
	});

	it("usuario inexistente → 404", async () => {
		const admin = await loginAs(await createTestUser({ role: "admin" }));
		expect((await apiFetch(`/admin/users/${crypto.randomUUID()}/security-events`, { cookie: admin })).status).toBe(404);
	});
});
