import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { getDb, runBatch } from "../../src/worker/db/client";
import { EVENT_TYPES, buildEventStatement, describeEvent, eventLabel, recordEvent } from "../../src/worker/services/audit";
import { createTestUser } from "./helpers";

describe("registro de eventos de seguridad (FR-034, FR-035)", () => {
	const db = getDb(env);

	it("recordEvent guarda fecha, tipo, usuario afectado, autor y detalle", async () => {
		const target = await createTestUser();
		const actor = await createTestUser({ role: "admin" });
		const id = await recordEvent(db, "USER_STATUS_CHANGED", {
			target: target.id,
			actor: actor.id,
			detail: { from: "active", to: "suspended" },
			at: 1_234,
		});
		const row = await env.DB.prepare("SELECT * FROM evento_seguridad WHERE id = ?").bind(id).first<Record<string, unknown>>();
		expect(row).toMatchObject({
			type: "USER_STATUS_CHANGED",
			occurred_at: 1_234,
			target_usuario_id: target.id,
			actor_usuario_id: actor.id,
		});
		expect(JSON.parse(String(row?.detail))).toEqual({ from: "active", to: "suspended" });
	});

	it("rechaza claves sensibles en el detalle (password, token, email)", async () => {
		for (const key of ["password", "newPassword", "token", "email"]) {
			await expect(recordEvent(db, "LOGIN_FAILED", { detail: { [key]: "x" } })).rejects.toThrow();
		}
	});

	it("buildEventStatement sirve dentro de un batch", async () => {
		const target = await createTestUser();
		const statement = buildEventStatement(db, "PROFILE_UPDATED", { target: target.id, actor: target.id });
		await runBatch(db, [statement]);
		const count = await env.DB.prepare(
			"SELECT COUNT(*) AS n FROM evento_seguridad WHERE type = 'PROFILE_UPDATED' AND target_usuario_id = ?",
		)
			.bind(target.id)
			.first<{ n: number }>();
		expect(count?.n).toBe(1);
	});

	it("eventLabel devuelve una etiqueta en español para cada tipo del catálogo", () => {
		expect(EVENT_TYPES).toHaveLength(14);
		for (const type of EVENT_TYPES) {
			expect(eventLabel(type)).toMatch(/\S/);
			expect(eventLabel(type)).not.toBe(type);
		}
		expect(eventLabel("USER_STATUS_CHANGED")).toBe("Cambio de estado");
	});

	it("describeEvent arma un texto en español sin datos sensibles", () => {
		expect(describeEvent("USER_STATUS_CHANGED", { from: "active", to: "suspended", reason: "Uso indebido" })).toBe(
			"De Activo a Suspendido. Motivo: Uso indebido",
		);
		expect(describeEvent("LOGIN_FAILED", { reason: "unknown_account" })).toBe("Cuenta no registrada");
		expect(describeEvent("LOGOUT", null)).toBeNull();
	});
});
