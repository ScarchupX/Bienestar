import { describe, expect, it } from "vitest";
import { NOTIFICATION_TYPES } from "@shared/schemas/profile";
import { apiFetch, createTestUser, json, loginAs } from "./helpers";

type Prefs = { preferences: { type: string; emailEnabled: boolean }[] };

describe("GET y PUT /me/notification-preferences (FR-019)", () => {
	it("GET devuelve los 5 tipos activados por defecto", async () => {
		const cookie = await loginAs(await createTestUser());
		const body = await json<Prefs>(await apiFetch("/me/notification-preferences", { cookie }));
		expect(body.preferences).toEqual(NOTIFICATION_TYPES.map((type) => ({ type, emailEnabled: true })));
	});

	it("PUT guarda las preferencias y persisten", async () => {
		const cookie = await loginAs(await createTestUser());
		const preferences = NOTIFICATION_TYPES.map((type, index) => ({ type, emailEnabled: index % 2 === 0 }));
		const saved = await apiFetch("/me/notification-preferences", { method: "PUT", cookie, body: { preferences } });
		expect(saved.status).toBe(200);
		expect(await json(saved)).toEqual({ preferences });
		expect(await json(await apiFetch("/me/notification-preferences", { cookie }))).toEqual({ preferences });
		// Se pueden volver a cambiar.
		const again = NOTIFICATION_TYPES.map((type) => ({ type, emailEnabled: false }));
		await apiFetch("/me/notification-preferences", { method: "PUT", cookie, body: { preferences: again } });
		expect(await json(await apiFetch("/me/notification-preferences", { cookie }))).toEqual({ preferences: again });
	});

	it("un tipo desconocido o una lista incompleta → 400", async () => {
		const cookie = await loginAs(await createTestUser());
		const unknown = [...NOTIFICATION_TYPES.slice(0, 4).map((type) => ({ type, emailEnabled: true })), { type: "otro", emailEnabled: true }];
		expect((await apiFetch("/me/notification-preferences", { method: "PUT", cookie, body: { preferences: unknown } })).status).toBe(400);
		const short = NOTIFICATION_TYPES.slice(0, 3).map((type) => ({ type, emailEnabled: true }));
		expect((await apiFetch("/me/notification-preferences", { method: "PUT", cookie, body: { preferences: short } })).status).toBe(400);
	});
});
