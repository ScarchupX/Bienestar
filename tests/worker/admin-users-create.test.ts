import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { apiFetch, createTestUser, json, loginAs, seedCatalogs } from "./helpers";

let admin: string;
let adminId: string;
let n = 0;

function unique() {
	n += 1;
	const suffix = `${Date.now() % 100000}${n}`.padStart(6, "0").slice(-6);
	return { dni: `61${suffix}`, email: `nuevo.${suffix}@unsch.edu.pe`, code: `30${suffix}`, cmp: suffix.slice(-5) };
}

beforeAll(async () => {
	await seedCatalogs();
	const user = await createTestUser({ role: "admin" });
	adminId = user.id;
	admin = await loginAs(user);
});

function create(body: Record<string, unknown>) {
	return apiFetch("/admin/users", { body, cookie: admin });
}

describe("POST /admin/users (FR-025 a FR-027)", () => {
	it("crea un estudiante con activación pendiente y, en el mismo batch, perfil, enlace, correo y eventos", async () => {
		const u = unique();
		const response = await create({
			role: "student",
			firstNames: "María José",
			lastNames: "Nueva Prueba",
			dni: u.dni,
			email: u.email.toUpperCase(),
			phone: "987654321",
			studentCode: u.code,
			schoolId: "esc-sistemas",
		});
		expect(response.status).toBe(201);
		const body = await json<Record<string, unknown>>(response);
		expect(body).toMatchObject({
			email: u.email,
			role: "student",
			status: "active",
			activationPending: true,
			code: u.code,
			studentCode: u.code,
			schoolId: "esc-sistemas",
			phone: "987654321",
			version: 1,
		});
		const text = JSON.stringify(body);
		expect(text).not.toMatch(/password|token/i);

		const id = String(body.id);
		const link = await env.DB.prepare("SELECT type, expires_at - created_at AS ttl, created_by FROM enlace_acceso WHERE usuario_id = ?")
			.bind(id)
			.first<{ type: string; ttl: number; created_by: string }>();
		expect(link).toEqual({ type: "activation", ttl: 72 * 60 * 60 * 1000, created_by: adminId });
		const mail = await env.DB.prepare("SELECT to_email, contains_link FROM correo_simulado WHERE usuario_id = ?")
			.bind(id)
			.first<{ to_email: string; contains_link: number }>();
		expect(mail).toEqual({ to_email: u.email, contains_link: 1 });
		const events = await env.DB.prepare("SELECT type, actor_usuario_id FROM evento_seguridad WHERE target_usuario_id = ? ORDER BY type")
			.bind(id)
			.all<{ type: string; actor_usuario_id: string }>();
		expect(events.results.map((e) => e.type)).toEqual(["ACTIVATION_LINK_SENT", "USER_CREATED"]);
		expect(events.results.every((e) => e.actor_usuario_id === adminId)).toBe(true);

		// Hasta activarse no puede ingresar.
		const login = await apiFetch("/auth/login", { body: { email: u.email, password: "Cualquiera1" } });
		expect(login.status).toBe(401);
	});

	it("crea un médico y un administrador con los campos de su rol", async () => {
		const d = unique();
		const doctor = await create({
			role: "doctor",
			firstNames: "Luis",
			lastNames: "Médico Nuevo",
			dni: d.dni,
			email: d.email,
			cmp: d.cmp,
			specialtyId: "esp-medicina",
		});
		expect(doctor.status).toBe(201);
		expect(await json(doctor)).toMatchObject({ role: "doctor", cmp: d.cmp, specialtyId: "esp-medicina", code: d.cmp });
		const a = unique();
		const adminUser = await create({
			role: "admin",
			firstNames: "Elena",
			lastNames: "Admin Nueva",
			dni: a.dni,
			email: a.email,
			position: "Asistente de la DBU",
		});
		expect(adminUser.status).toBe(201);
		expect(await json(adminUser)).toMatchObject({ role: "admin", position: "Asistente de la DBU", code: null });
	});

	it("falta un campo del rol → 400 con fields", async () => {
		const u = unique();
		const response = await create({ role: "student", firstNames: "A", lastNames: "B", dni: u.dni, email: u.email, schoolId: "esc-sistemas" });
		expect(response.status).toBe(400);
		const body = await json<{ error: { code: string; fields: Record<string, string> } }>(response);
		expect(body.error.code).toBe("VALIDATION_ERROR");
		expect(body.error.fields.studentCode).toBe("El código de estudiante debe tener 8 dígitos.");
	});

	it("médico con especialidad que no admite reserva → 400", async () => {
		const u = unique();
		const response = await create({
			role: "doctor",
			firstNames: "A",
			lastNames: "B",
			dni: u.dni,
			email: u.email,
			cmp: u.cmp,
			specialtyId: "esp-topico",
		});
		expect(response.status).toBe(400);
		expect((await json<{ error: { fields: Record<string, string> } }>(response)).error.fields.specialtyId).toBeDefined();
	});

	it.each(["email", "dni", "studentCode"] as const)("%s duplicado → 409 DUPLICATE_VALUE con fields", async (field) => {
		const existing = await createTestUser({ role: "student" });
		const u = unique();
		const body: Record<string, unknown> = {
			role: "student",
			firstNames: "A",
			lastNames: "B",
			dni: u.dni,
			email: u.email,
			studentCode: u.code,
			schoolId: "esc-sistemas",
		};
		body[field] = field === "studentCode" ? existing.code : existing[field];
		const response = await create(body);
		expect(response.status).toBe(409);
		const error = (await json<{ error: { code: string; fields: Record<string, string> } }>(response)).error;
		expect(error.code).toBe("DUPLICATE_VALUE");
		expect(Object.keys(error.fields)).toEqual([field]);
	});

	it("CMP duplicado → 409 con fields.cmp", async () => {
		const existing = await createTestUser({ role: "doctor" });
		const u = unique();
		const response = await create({
			role: "doctor",
			firstNames: "A",
			lastNames: "B",
			dni: u.dni,
			email: u.email,
			cmp: existing.code,
			specialtyId: "esp-medicina",
		});
		expect(response.status).toBe(409);
		expect((await json<{ error: { fields: Record<string, string> } }>(response)).error.fields).toHaveProperty("cmp");
	});
});
