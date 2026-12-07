import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/worker/app";
import { getDb } from "../../src/worker/db/client";
import { requireRole } from "../../src/worker/middleware/role";
import { requireSession } from "../../src/worker/middleware/session";
import { SESSION_COOKIE } from "../../src/worker/services/cookies";
import { SESSION_IDLE_MS, createSession } from "../../src/worker/services/sessions";
import { createTestUser } from "./helpers";

const app = createApp();
app.get("/__private", requireSession, (c) => c.json({ userId: c.get("auth").user.id }));
app.get("/__admin", requireSession, requireRole("admin"), (c) => c.json({ ok: true }));

const db = getDb(env);

async function cookieFor(userId: string, at = Date.now()) {
	const { token } = await createSession(db, userId, at);
	return `${SESSION_COOKIE}=${token}`;
}

function get(path: string, cookie?: string) {
	return app.request(path, { headers: cookie ? { Cookie: cookie } : {} }, env);
}

async function codeOf(response: Response) {
	return ((await response.json()) as { error: { code: string } }).error.code;
}

describe("requireSession y requireRole (research R8, FR-010)", () => {
	let student: string;
	let doctor: string;
	let admin: string;

	beforeAll(async () => {
		student = (await createTestUser({ role: "student" })).id;
		doctor = (await createTestUser({ role: "doctor" })).id;
		admin = (await createTestUser({ role: "admin" })).id;
	});

	it("sin cookie → 401 UNAUTHENTICATED", async () => {
		const response = await get("/api/v1/__private");
		expect(response.status).toBe(401);
		expect(await codeOf(response)).toBe("UNAUTHENTICATED");
	});

	it("token inválido → 401", async () => {
		expect((await get("/api/v1/__private", `${SESSION_COOKIE}=${"x".repeat(43)}`)).status).toBe(401);
	});

	it("sesión caducada → 401", async () => {
		const cookie = await cookieFor(student, Date.now() - SESSION_IDLE_MS - 1000);
		expect((await get("/api/v1/__private", cookie)).status).toBe(401);
	});

	it("sesión válida → carga el usuario en el contexto", async () => {
		const response = await get("/api/v1/__private", await cookieFor(student));
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ userId: student });
	});

	it("rechaza la sesión de un usuario que pasó a suspended o inactive", async () => {
		const suspended = await createTestUser({ role: "student" });
		const cookie = await cookieFor(suspended.id);
		await env.DB.prepare("UPDATE usuario SET status = 'suspended' WHERE id = ?").bind(suspended.id).run();
		const response = await get("/api/v1/__private", cookie);
		expect(response.status).toBe(403);
		expect(await codeOf(response)).toBe("ACCOUNT_SUSPENDED");

		const inactive = await createTestUser({ role: "doctor" });
		const cookie2 = await cookieFor(inactive.id);
		await env.DB.prepare("UPDATE usuario SET status = 'inactive' WHERE id = ?").bind(inactive.id).run();
		expect(await codeOf(await get("/api/v1/__private", cookie2))).toBe("ACCOUNT_INACTIVE");
	});

	it("una sesión revocada por suspensión informa la suspensión (caso límite de la spec)", async () => {
		const user = await createTestUser({ role: "student" });
		const cookie = await cookieFor(user.id);
		await env.DB.batch([
			env.DB.prepare("UPDATE usuario SET status = 'suspended' WHERE id = ?").bind(user.id),
			env.DB.prepare("UPDATE sesion SET revoked_at = ?, revoked_reason = 'account_suspended' WHERE usuario_id = ?").bind(
				Date.now(),
				user.id,
			),
		]);
		expect(await codeOf(await get("/api/v1/__private", cookie))).toBe("ACCOUNT_SUSPENDED");
	});

	it("requireRole('admin') responde 403 FORBIDDEN a estudiante y médico, y deja pasar al administrador", async () => {
		for (const userId of [student, doctor]) {
			const response = await get("/api/v1/__admin", await cookieFor(userId));
			expect(response.status).toBe(403);
			expect(await codeOf(response)).toBe("FORBIDDEN");
		}
		expect((await get("/api/v1/__admin", await cookieFor(admin))).status).toBe(200);
	});
});
