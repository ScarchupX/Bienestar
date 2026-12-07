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

describe("Cobertura de la matriz (SC-002)", () => {
	it("cubre las 24 operaciones de contracts/README.md", () => {
		expect(PROTECTED_ROUTES.length + PUBLIC_ROUTES.length).toBe(24);
	});

	it.each(PUBLIC_ROUTES)("$method $path es pública", async (route) => {
		const response = await apiFetch(route.path, { method: route.method, body: route.body });
		// El login con credenciales falsas responde 401 INVALID_CREDENTIALS: no es un rechazo por sesión.
		const body = (await response.json().catch(() => ({}))) as { error?: { code?: string } };
		expect(["UNAUTHENTICATED", "FORBIDDEN", "CSRF_REJECTED"]).not.toContain(body.error?.code);
	});
});
