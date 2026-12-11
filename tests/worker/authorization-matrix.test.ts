/**
 * Matriz de permisos de contracts/README.md (CHK013, SC-002) como tabla de datos. Se amplía en cada
 * historia con sus rutas protegidas.
 */
import type { Role } from "@shared/roles";
import { beforeAll, describe, expect, it } from "vitest";
import { apiFetch, createTestUser, loginAs } from "./helpers";

interface ProtectedRoute {
	method: "GET" | "POST" | "PATCH" | "PUT";
	path: string;
	allowed: Role[];
	body?: unknown;
}

const ALL: Role[] = ["student", "doctor", "admin"];
const SOME_ID = "00000000-0000-4000-8000-000000000000";

export const PROTECTED_ROUTES: ProtectedRoute[] = [
	{ method: "GET", path: "/auth/session", allowed: ALL },
	{ method: "POST", path: "/auth/logout", allowed: ALL },
	// Historia 4: perfil propio (todos los roles).
	{ method: "GET", path: "/me/profile", allowed: ALL },
	{ method: "PATCH", path: "/me/profile", allowed: ALL, body: { phone: null } },
	{ method: "POST", path: "/me/password", allowed: ALL, body: {} },
	{ method: "GET", path: "/me/notification-preferences", allowed: ALL },
	{ method: "PUT", path: "/me/notification-preferences", allowed: ALL, body: {} },
	// Historia 2: administración (solo admin).
	{ method: "GET", path: "/admin/catalogs", allowed: ["admin"] },
	{ method: "GET", path: "/admin/users", allowed: ["admin"] },
	{ method: "POST", path: "/admin/users", allowed: ["admin"], body: {} },
	{ method: "GET", path: `/admin/users/${SOME_ID}`, allowed: ["admin"] },
	{ method: "PATCH", path: `/admin/users/${SOME_ID}`, allowed: ["admin"], body: { version: 1 } },
	{ method: "POST", path: `/admin/users/${SOME_ID}/status`, allowed: ["admin"], body: { status: "active", version: 1 } },
	{ method: "POST", path: `/admin/users/${SOME_ID}/activation-link`, allowed: ["admin"] },
	{ method: "POST", path: `/admin/users/${SOME_ID}/reset-link`, allowed: ["admin"] },
	{ method: "GET", path: `/admin/users/${SOME_ID}/security-events`, allowed: ["admin"] },
	{ method: "GET", path: "/admin/outbox", allowed: ["admin"] },
	{ method: "GET", path: `/admin/outbox/${SOME_ID}`, allowed: ["admin"] },
	// Feature 002, historia 1: horarios y agenda (solo admin).
	{ method: "GET", path: "/admin/schedule-catalogs", allowed: ["admin"] },
	{ method: "GET", path: `/admin/schedules?doctorId=${SOME_ID}`, allowed: ["admin"] },
	{ method: "POST", path: "/admin/schedules", allowed: ["admin"], body: {} },
	{ method: "PATCH", path: `/admin/schedules/${SOME_ID}`, allowed: ["admin"], body: {} },
	{ method: "POST", path: `/admin/schedules/${SOME_ID}/deactivate`, allowed: ["admin"], body: { version: 1 } },
	{ method: "GET", path: `/admin/agenda?doctorId=${SOME_ID}&weekStart=2026-12-07`, allowed: ["admin"] },
	{ method: "GET", path: "/admin/closures", allowed: ["admin"] },
	{ method: "POST", path: "/admin/closures", allowed: ["admin"], body: { date: "2027-01-04", reason: "Motivo de prueba" } },
	{ method: "POST", path: `/admin/closures/${SOME_ID}/reopen`, allowed: ["admin"] },
	{ method: "POST", path: `/admin/blocks/${SOME_ID}/reopen`, allowed: ["admin"] },
	// Historia 2: disponibilidad (estudiante y administrador).
	{ method: "GET", path: "/specialties", allowed: ["student", "admin"] },
	{ method: "GET", path: `/availability?doctorId=${SOME_ID}&weekStart=2026-12-07`, allowed: ["student", "admin"] },
	// Historia 3: reserva (solo estudiante, sobre sus propias citas).
	{ method: "POST", path: "/me/appointments", allowed: ["student"], body: { blockId: SOME_ID, acceptRules: true } },
	{ method: "GET", path: `/me/appointments/${SOME_ID}`, allowed: ["student"] },
	{ method: "GET", path: "/me/appointments", allowed: ["student"] },
	{ method: "GET", path: "/me/dashboard", allowed: ["student"] },
	// Feature 005: asistente virtual (solo estudiante).
	{ method: "POST", path: "/me/assistant", allowed: ["student"], body: { messages: [{ role: "user", content: "Hola" }] } },
	{
		method: "POST",
		path: `/me/appointments/${SOME_ID}/cancel`,
		allowed: ["student"],
		body: { reason: "Motivo de prueba", version: 1, acknowledgeLate: false },
	},
	{
		method: "POST",
		path: `/me/appointments/${SOME_ID}/reschedule`,
		allowed: ["student"],
		body: { blockId: SOME_ID, version: 1, acknowledgeLate: false },
	},
];

const cookies = {} as Record<Role, string>;

beforeAll(async () => {
	for (const role of ALL) cookies[role] = await loginAs(await createTestUser({ role }));
});

describe.each(PROTECTED_ROUTES)("$method $path", (route) => {
	it("sin sesión → 401", async () => {
		const response = await apiFetch(route.path, { method: route.method, body: route.body });
		expect(response.status).toBe(401);
	});

	it.each(ALL.filter((role) => !route.allowed.includes(role)))("rol %s → 403", async (role) => {
		const response = await apiFetch(route.path, { method: route.method, body: route.body, cookie: cookies[role] });
		expect(response.status).toBe(403);
	});
});

/** Operaciones públicas de la matriz: nunca exigen sesión (no responden 401 ni 403). */
const PUBLIC_ROUTES: { method: "GET" | "POST"; path: string; body?: unknown }[] = [
	{ method: "GET", path: "/health" },
	{ method: "GET", path: "/demo/accounts" },
	{ method: "POST", path: "/auth/login", body: { email: "x@unsch.edu.pe", password: "Algo2026x" } },
	{ method: "POST", path: "/auth/password-reset", body: { email: "x@unsch.edu.pe" } },
	{ method: "POST", path: "/auth/links/verify", body: { token: "a".repeat(43) } },
	{ method: "POST", path: "/auth/set-password", body: { token: "a".repeat(43), password: "Algo2026x", passwordConfirmation: "Algo2026x" } },
];

describe("Reserva sin Origin válido (CSRF)", () => {
	it.each([{ Origin: "" }, { Origin: "https://otro.ejemplo.pe" }])("responde 403 con %o", async (headers) => {
		const response = await apiFetch("/me/appointments", {
			method: "POST",
			cookie: cookies.student,
			headers,
			body: { blockId: SOME_ID, acceptRules: true },
		});
		expect(response.status).toBe(403);
	});
});

describe("Cobertura de la matriz (SC-002)", () => {
	it("cubre las operaciones de contracts/README.md (24 de la feature 001, las de la 002 y el asistente de la 005)", () => {
		expect(PROTECTED_ROUTES.length + PUBLIC_ROUTES.length).toBe(43);
	});

	it.each(PUBLIC_ROUTES)("$method $path es pública", async (route) => {
		const response = await apiFetch(route.path, { method: route.method, body: route.body });
		// El login con credenciales falsas responde 401 INVALID_CREDENTIALS: no es un rechazo por sesión.
		const body = (await response.json().catch(() => ({}))) as { error?: { code?: string } };
		expect(["UNAUTHENTICATED", "FORBIDDEN", "CSRF_REJECTED"]).not.toContain(body.error?.code);
	});
});
