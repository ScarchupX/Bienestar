import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { ACTIVATION_TTL_MS, RESET_TTL_MS, findValidLink, issueLink } from "../../src/worker/services/links";
import { sha256Base64Url } from "../../src/worker/services/sessions";
import { createTestUser } from "./helpers";

describe("enlaces de activación y restablecimiento (research R6, FR-022, FR-027)", () => {
	const db = getDb(env);

	it("issueLink crea un token de 43 caracteres base64url y guarda solo su SHA-256", async () => {
		const user = await createTestUser({ activated: false });
		const { token, link } = await issueLink(db, user.id, "activation", { now: 1_000 });
		expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(link.tokenHash).toBe(await sha256Base64Url(token));
		const row = await env.DB.prepare("SELECT token_hash FROM enlace_acceso WHERE id = ?").bind(link.id).first<{ token_hash: string }>();
		expect(row?.token_hash).not.toBe(token);
	});

	it("la activación vence a las 72 h y el restablecimiento a los 30 min", async () => {
		expect(ACTIVATION_TTL_MS).toBe(72 * 60 * 60 * 1000);
		expect(RESET_TTL_MS).toBe(30 * 60 * 1000);
		const user = await createTestUser();
		const activation = await issueLink(db, user.id, "activation", { now: 0 });
		const reset = await issueLink(db, user.id, "reset", { now: 0 });
		expect(activation.link.expiresAt).toBe(ACTIVATION_TTL_MS);
		expect(reset.link.expiresAt).toBe(RESET_TTL_MS);
		expect(await findValidLink(db, reset.token, RESET_TTL_MS - 1)).not.toBeNull();
		expect(await findValidLink(db, reset.token, RESET_TTL_MS + 1)).toBeNull();
	});

	it("un enlace nuevo reemplaza (superseded_at) a los vigentes del mismo usuario y tipo", async () => {
		const user = await createTestUser();
		const first = await issueLink(db, user.id, "reset", { now: 10 });
		const otherType = await issueLink(db, user.id, "activation", { now: 10 });
		const second = await issueLink(db, user.id, "reset", { now: 20 });
		expect(await findValidLink(db, first.token, 30)).toBeNull();
		expect(await findValidLink(db, second.token, 30)).not.toBeNull();
		expect(await findValidLink(db, otherType.token, 30)).not.toBeNull();
		const row = await env.DB.prepare("SELECT superseded_at FROM enlace_acceso WHERE id = ?").bind(first.link.id).first<{ superseded_at: number }>();
		expect(row?.superseded_at).toBe(20);
	});

	it("findValidLink devuelve null si el enlace está usado o el token no existe", async () => {
		const user = await createTestUser();
		const { token, link } = await issueLink(db, user.id, "reset", { now: 100 });
		await env.DB.prepare("UPDATE enlace_acceso SET used_at = ? WHERE id = ?").bind(150, link.id).run();
		expect(await findValidLink(db, token, 200)).toBeNull();
		expect(await findValidLink(db, "z".repeat(43), 200)).toBeNull();
	});
});
