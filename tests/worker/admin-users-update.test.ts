import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { apiFetch, createTestUser, json, loginAs } from "./helpers";

let admin: string;

beforeAll(async () => {
	admin = await loginAs(await createTestUser({ role: "admin" }));
});

describe("GET y PATCH /admin/users/{id} (FR-029, R13)", () => {
	it("GET devuelve el detalle con los campos del rol", async () => {
		const user = await createTestUser({ role: "doctor" });
		const response = await apiFetch(`/admin/users/${user.id}`, { cookie: admin });
		expect(response.status).toBe(200);
		expect(await json(response)).toMatchObject({
			id: user.id,
			firstNames: user.firstNames,
			lastNames: user.lastNames,
			cmp: user.code,
			specialtyId: "esp-medicina",
			statusReason: null,
			createdAt: expect.any(Number),
		});
	});

	it("edita los campos comunes y los del rol, sube la versión y registra USER_UPDATED", async () => {
		const user = await createTestUser({ role: "student" });
		const response = await apiFetch(`/admin/users/${user.id}`, {
			method: "PATCH",
			cookie: admin,
			body: { version: 1, lastNames: "Gutiérrez Ñaupa", phone: "912345678", studentCode: "11112222" },
		});
		expect(response.status).toBe(200);
		const body = await json<Record<string, unknown>>(response);
		expect(body).toMatchObject({ lastNames: "Gutiérrez Ñaupa", phone: "912345678", studentCode: "11112222", version: 2 });
		const row = await env.DB.prepare("SELECT search_text FROM usuario WHERE id = ?").bind(user.id).first<{ search_text: string }>();
		expect(row?.search_text.startsWith("gutierrez naupa")).toBe(true);
		const event = await env.DB.prepare("SELECT detail FROM evento_seguridad WHERE type = 'USER_UPDATED' AND target_usuario_id = ?")
			.bind(user.id)
			.first<{ detail: string }>();
		expect(JSON.parse(event!.detail).fields).toEqual(expect.arrayContaining(["lastNames", "phone", "studentCode"]));
	});

	it("rechaza role", async () => {
		const user = await createTestUser();
		const response = await apiFetch(`/admin/users/${user.id}`, { method: "PATCH", cookie: admin, body: { version: 1, role: "admin" } });
		expect(response.status).toBe(400);
	});

	it("versión desactualizada → 409 VERSION_CONFLICT", async () => {
		const user = await createTestUser();
		await apiFetch(`/admin/users/${user.id}`, { method: "PATCH", cookie: admin, body: { version: 1, firstNames: "Primero" } });
		const response = await apiFetch(`/admin/users/${user.id}`, { method: "PATCH", cookie: admin, body: { version: 1, firstNames: "Segundo" } });
		expect(response.status).toBe(409);
		expect((await json<{ error: { code: string } }>(response)).error.code).toBe("VERSION_CONFLICT");
	});

	it("duplicado → 409 DUPLICATE_VALUE", async () => {
		const other = await createTestUser();
		const user = await createTestUser();
		const response = await apiFetch(`/admin/users/${user.id}`, { method: "PATCH", cookie: admin, body: { version: 1, dni: other.dni } });
		expect(response.status).toBe(409);
		expect((await json<{ error: { code: string; fields: Record<string, string> } }>(response)).error).toMatchObject({
			code: "DUPLICATE_VALUE",
			fields: { dni: expect.any(String) },
		});
	});

	it("id inexistente → 404", async () => {
		const id = crypto.randomUUID();
		expect((await apiFetch(`/admin/users/${id}`, { cookie: admin })).status).toBe(404);
		expect((await apiFetch(`/admin/users/${id}`, { method: "PATCH", cookie: admin, body: { version: 1, firstNames: "X" } })).status).toBe(404);
	});
});
