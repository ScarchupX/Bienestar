import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { apiFetch, createTestUser, json, loginAs } from "./helpers";

describe("GET y PATCH /me/profile (FR-016, FR-017, CHK014)", () => {
	it("devuelve solo los datos del usuario de la sesión con los campos del rol", async () => {
		const user = await createTestUser({ role: "student" });
		await createTestUser({ role: "student" });
		const cookie = await loginAs(user);
		const response = await apiFetch("/me/profile", { cookie });
		expect(response.status).toBe(200);
		const body = await json<Record<string, unknown>>(response);
		expect(body).toMatchObject({
			id: user.id,
			email: user.email,
			role: "student",
			firstNames: user.firstNames,
			lastNames: user.lastNames,
			dni: user.dni,
			phone: null,
			studentCode: user.code,
			school: "Ingeniería de Sistemas",
			passwordChangedAt: expect.any(Number),
		});
		expect(JSON.stringify(body)).not.toMatch(/password_hash|passwordHash|salt/i);
	});

	it("médico y administrador reciben sus campos", async () => {
		const doctor = await createTestUser({ role: "doctor" });
		expect(await json(await apiFetch("/me/profile", { cookie: await loginAs(doctor) }))).toMatchObject({
			cmp: doctor.code,
			specialty: "Medicina General",
		});
		const admin = await createTestUser({ role: "admin" });
		expect(await json(await apiFetch("/me/profile", { cookie: await loginAs(admin) }))).toMatchObject({ position: "Jefe de la DBU" });
	});

	it("PATCH acepta solo phone y registra PROFILE_UPDATED", async () => {
		const user = await createTestUser();
		const cookie = await loginAs(user);
		const response = await apiFetch("/me/profile", { method: "PATCH", cookie, body: { phone: "987654321" } });
		expect(response.status).toBe(200);
		expect(await json(response)).toMatchObject({ phone: "987654321" });
		const cleared = await apiFetch("/me/profile", { method: "PATCH", cookie, body: { phone: null } });
		expect(await json(cleared)).toMatchObject({ phone: null });
		const events = await env.DB.prepare("SELECT detail FROM evento_seguridad WHERE type = 'PROFILE_UPDATED' AND target_usuario_id = ?")
			.bind(user.id)
			.all<{ detail: string }>();
		expect(events.results).toHaveLength(2);
		expect(JSON.parse(events.results[0]!.detail)).toEqual({ fields: ["phone"] });
	});

	it.each([
		[{ phone: "12345" }],
		[{ phone: "987654321", firstNames: "Otro" }],
		[{ phone: "987654321", id: "otro-usuario" }],
		[{ email: "otro@unsch.edu.pe" }],
	])("PATCH inválido o con otros campos → 400 (%o)", async (body) => {
		const user = await createTestUser();
		const response = await apiFetch("/me/profile", { method: "PATCH", cookie: await loginAs(user), body });
		expect(response.status).toBe(400);
	});
});
