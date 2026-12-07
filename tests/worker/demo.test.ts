import { describe, expect, it } from "vitest";
import { apiFetch, json } from "./helpers";

describe("GET /demo/accounts (FR-008)", () => {
	it("con DEMO_MODE=true → 200 con una cuenta por rol", async () => {
		const response = await apiFetch("/demo/accounts", { env: { DEMO_MODE: "true", APP_ENV: "demo" } });
		expect(response.status).toBe(200);
		const { accounts } = await json<{ accounts: { role: string; email: string; password: string; displayName: string; detail: string }[] }>(response);
		expect(accounts.map((account) => account.role).sort()).toEqual(["admin", "doctor", "student"]);
		for (const account of accounts) {
			expect(account.email).toMatch(/\.demo@unsch\.edu\.pe$/);
			expect(account.password.length).toBeGreaterThanOrEqual(8);
			expect(account.displayName).not.toBe("");
			expect(account.detail).not.toBe("");
		}
	});

	it("con DEMO_MODE=false → 404", async () => {
		const response = await apiFetch("/demo/accounts", { env: { DEMO_MODE: "false", APP_ENV: "local" } });
		expect(response.status).toBe(404);
	});
});
