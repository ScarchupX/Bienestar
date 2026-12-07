import { describe, expect, it } from "vitest";
import { apiFetch, createTestUser, json, loginAs } from "./helpers";

describe("GET /admin/catalogs", () => {
	it("devuelve las especialidades con bookable y las escuelas con su facultad", async () => {
		const admin = await loginAs(await createTestUser({ role: "admin" }));
		const response = await apiFetch("/admin/catalogs", { cookie: admin });
		expect(response.status).toBe(200);
		const body = await json<{ specialties: unknown[]; schools: unknown[] }>(response);
		expect(body.specialties).toEqual(
			expect.arrayContaining([
				{ id: "esp-medicina", name: expect.any(String), bookable: true },
				{ id: "esp-topico", name: expect.any(String), bookable: false },
			]),
		);
		expect(body.schools).toEqual(expect.arrayContaining([{ id: "esc-sistemas", name: expect.any(String), faculty: expect.any(String) }]));
	});
});
