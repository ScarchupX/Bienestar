import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { changeUserStatus } from "../../src/worker/services/users";
import { apiFetch, createTestUser, json, loginAs } from "./helpers";

let admin: string;
let adminId: string;

beforeAll(async () => {
	const user = await createTestUser({ role: "admin" });
	adminId = user.id;
	admin = await loginAs(user);
});

function changeStatus(id: string, body: Record<string, unknown>, cookie = admin) {
	return apiFetch(`/admin/users/${id}/status`, { cookie, body });
}

describe("POST /admin/users/{id}/status (FR-030, FR-031)", () => {
	it.each([
		["suspended", "account_suspended", "ACCOUNT_SUSPENDED"],
		["inactive", "account_inactive", "ACCOUNT_INACTIVE"],
	] as const)("pasar a %s guarda el motivo, revoca las sesiones y registra el evento", async (status, reason, code) => {
		const user = await createTestUser();
		const session = await loginAs(user);
		const response = await changeStatus(user.id, { status, reason: "Motivo de prueba suficiente", version: 1 });
		expect(response.status).toBe(200);
		expect(await json(response)).toMatchObject({ status, statusReason: "Motivo de prueba suficiente", statusChangedAt: expect.any(Number), version: 2 });
		const sessions = await env.DB.prepare("SELECT revoked_reason FROM sesion WHERE usuario_id = ?").bind(user.id).all<{ revoked_reason: string }>();
		expect(sessions.results.every((row) => row.revoked_reason === reason)).toBe(true);
		const me = await apiFetch("/auth/session", { cookie: session });
		expect(me.status).toBe(403);
		expect((await json<{ error: { code: string } }>(me)).error.code).toBe(code);
		const event = await env.DB.prepare("SELECT detail, actor_usuario_id FROM evento_seguridad WHERE type = 'USER_STATUS_CHANGED' AND target_usuario_id = ?")
			.bind(user.id)
			.first<{ detail: string; actor_usuario_id: string }>();
		expect(JSON.parse(event!.detail)).toEqual({ from: "active", to: status, reason: "Motivo de prueba suficiente" });
		expect(event?.actor_usuario_id).toBe(adminId);
	});

	it("suspender sin motivo o con menos de 5 caracteres → 400", async () => {
		const user = await createTestUser();
		expect((await changeStatus(user.id, { status: "suspended", version: 1 })).status).toBe(400);
		expect((await changeStatus(user.id, { status: "suspended", reason: "abc", version: 1 })).status).toBe(400);
	});

	it("reactivar permite ingresar con la contraseña anterior (CHK011)", async () => {
		const user = await createTestUser();
		await changeStatus(user.id, { status: "suspended", reason: "Motivo temporal", version: 1 });
		const response = await changeStatus(user.id, { status: "active", version: 2 });
		expect(response.status).toBe(200);
		expect(await json(response)).toMatchObject({ status: "active", statusReason: null });
		expect((await apiFetch("/auth/login", { body: { email: user.email, password: user.password } })).status).toBe(200);
	});

	it("sobre sí mismo → 409 SELF_STATUS_CHANGE_FORBIDDEN", async () => {
		const response = await changeStatus(adminId, { status: "suspended", reason: "Me suspendo yo", version: 1 });
		expect(response.status).toBe(409);
		expect((await json<{ error: { code: string } }>(response)).error.code).toBe("SELF_STATUS_CHANGE_FORBIDDEN");
	});

	it("sobre el último administrador activo → 409 LAST_ACTIVE_ADMIN", async () => {
		// Por la API el actor siempre es otro administrador activo, así que la regla se prueba en el
		// servicio (cubre carreras entre dos administradores que se desactivan a la vez).
		const target = await createTestUser({ role: "admin" });
		const actor = await createTestUser({ role: "student" });
		await env.DB.prepare("UPDATE usuario SET status = 'inactive' WHERE role = 'admin' AND id <> ?").bind(target.id).run();
		try {
			await expect(
				changeUserStatus(getDb(env), {
					actorId: actor.id,
					userId: target.id,
					input: { status: "suspended", reason: "Último administrador", version: 1 },
					now: Date.now(),
				}),
			).rejects.toMatchObject({ code: "LAST_ACTIVE_ADMIN" });
		} finally {
			await env.DB.prepare("UPDATE usuario SET status = 'active' WHERE id = ?").bind(adminId).run();
		}
	});

	it("versión desactualizada → 409 VERSION_CONFLICT", async () => {
		const user = await createTestUser();
		await changeStatus(user.id, { status: "suspended", reason: "Primera vez", version: 1 });
		const response = await changeStatus(user.id, { status: "inactive", reason: "Segunda vez", version: 1 });
		expect(response.status).toBe(409);
		expect((await json<{ error: { code: string } }>(response)).error.code).toBe("VERSION_CONFLICT");
	});
});
