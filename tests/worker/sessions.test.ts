import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { SESSION_COOKIE, clearSessionCookie, sessionCookie } from "../../src/worker/services/cookies";
import {
	ACTIVITY_REFRESH_MS,
	SESSION_IDLE_MS,
	createSession,
	revokeAllForUser,
	revokeSession,
	sha256Base64Url,
	validateSession,
} from "../../src/worker/services/sessions";
import { createTestUser } from "./helpers";

const HOUR = 60 * 60 * 1000;

describe("sesiones con estado en D1 (research R3, FR-006, FR-007)", () => {
	const db = getDb(env);
	let userId: string;

	beforeEach(async () => {
		userId = (await createTestUser({ role: "student" })).id;
	});

	it("createSession devuelve un token de 32 bytes en base64url y guarda solo su SHA-256", async () => {
		const { token, session } = await createSession(db, userId, 1_000);
		expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(session.tokenHash).toBe(await sha256Base64Url(token));
		expect(session.tokenHash).not.toBe(token);
		const row = await env.DB.prepare("SELECT * FROM sesion WHERE id = ?").bind(session.id).first<Record<string, unknown>>();
		expect(JSON.stringify(row)).not.toContain(token);
	});

	it("caduca a las 8 horas desde la última actividad", async () => {
		const start = 1_000_000;
		expect(SESSION_IDLE_MS).toBe(8 * HOUR);
		const stillValid = await createSession(db, userId, start);
		expect(await validateSession(db, stillValid.token, start + 8 * HOUR - 1)).not.toBeNull();
		const expired = await createSession(db, userId, start);
		expect(await validateSession(db, expired.token, start + 8 * HOUR + 1)).toBeNull();
	});

	it("la actividad renueva la caducidad, pero last_activity_at solo se escribe tras más de 5 minutos", async () => {
		expect(ACTIVITY_REFRESH_MS).toBe(5 * 60 * 1000);
		const start = 2_000_000;
		const { token, session } = await createSession(db, userId, start);
		await validateSession(db, token, start + 4 * 60 * 1000);
		let row = await env.DB.prepare("SELECT last_activity_at, expires_at FROM sesion WHERE id = ?").bind(session.id).first<{ last_activity_at: number; expires_at: number }>();
		expect(row?.last_activity_at).toBe(start);

		const later = start + 6 * 60 * 1000;
		await validateSession(db, token, later);
		row = await env.DB.prepare("SELECT last_activity_at, expires_at FROM sesion WHERE id = ?").bind(session.id).first();
		expect(row?.last_activity_at).toBe(later);
		expect(row?.expires_at).toBe(later + SESSION_IDLE_MS);
		// Válida 7 h después de la última actividad, aunque hayan pasado más de 8 h desde el inicio.
		expect(await validateSession(db, token, later + 7 * HOUR)).not.toBeNull();
	});

	it("rechaza sesiones revocadas y tokens desconocidos", async () => {
		const { token, session } = await createSession(db, userId, 3_000);
		await revokeSession(db, session.id, "logout", 3_500);
		expect(await validateSession(db, token, 4_000)).toBeNull();
		expect(await validateSession(db, "x".repeat(43), 4_000)).toBeNull();
	});

	it("revokeAllForUser revoca todas las sesiones salvo la indicada", async () => {
		const a = await createSession(db, userId, 5_000);
		const b = await createSession(db, userId, 5_000);
		const c = await createSession(db, userId, 5_000);
		// Varias sesiones simultáneas son válidas (FR-007).
		expect(await validateSession(db, a.token, 5_100)).not.toBeNull();
		expect(await validateSession(db, b.token, 5_100)).not.toBeNull();
		await revokeAllForUser(db, userId, "password_changed", 6_000, a.session.id);
		expect(await validateSession(db, a.token, 6_100)).not.toBeNull();
		expect(await validateSession(db, b.token, 6_100)).toBeNull();
		expect(await validateSession(db, c.token, 6_100)).toBeNull();
		const revoked = await env.DB.prepare("SELECT revoked_reason FROM sesion WHERE id = ?").bind(b.session.id).first<{ revoked_reason: string }>();
		expect(revoked?.revoked_reason).toBe("password_changed");
	});

	it("la cookie es __Host-bienestar_session con HttpOnly, Secure, SameSite=Lax, Path=/ y sin Domain", () => {
		expect(SESSION_COOKIE).toBe("__Host-bienestar_session");
		const header = sessionCookie("abc");
		expect(header).toMatch(/^__Host-bienestar_session=abc;/);
		expect(header).toContain("HttpOnly");
		expect(header).toContain("Secure");
		expect(header).toContain("SameSite=Lax");
		expect(header).toContain("Path=/");
		expect(header).not.toMatch(/Domain=/i);
		expect(clearSessionCookie()).toContain("Max-Age=0");
	});
});
