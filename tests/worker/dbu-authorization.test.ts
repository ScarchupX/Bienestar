/** Matriz de permisos de las rutas nuevas (FR-026, SC-009). */
import type { ApiErrorBody } from "@shared/errors";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { createSessionDoctor } from "./clinical-helpers";
import { apiFetch, json } from "./helpers";
import { createStudent, row } from "./schedule-helpers";

const PERIOD = "from=2020-01-01&to=2020-01-31";

/** Todas las rutas de la feature 004 reservadas al administrador. */
const ADMIN_ROUTES: [method: string, path: string][] = [
	["GET", "/admin/dashboard"],
	["GET", "/admin/penalties"],
	["POST", "/admin/penalties/x/revoke"],
	["GET", "/admin/absences"],
	["POST", "/admin/absences/x/confirm"],
	["POST", "/admin/absences/x/justify"],
	["GET", "/admin/medications"],
	["POST", "/admin/medications"],
	["PUT", "/admin/medications/x"],
	["POST", "/admin/medications/x/lots"],
	["GET", "/admin/medications/x/kardex"],
	["GET", "/admin/medications/x/kardex?format=csv"],
	["POST", "/admin/lots/x/writeoff"],
	["POST", "/admin/prescriptions/lookup"],
	["POST", "/admin/prescriptions/x/dispense"],
	["GET", `/admin/reports/appointments?${PERIOD}`],
	["GET", `/admin/reports/absences?${PERIOD}`],
	["GET", `/admin/reports/consumption?${PERIOD}&format=csv`],
];

const NOTIFICATION_ROUTES: [method: string, path: string][] = [
	["GET", "/me/notifications"],
	["POST", "/me/notifications/read-all"],
	["POST", "/me/notifications/x/read"],
];

const call = (method: string, path: string, cookie?: string) =>
	apiFetch(path, { method, cookie, body: method === "GET" ? undefined : {} });

let student: Awaited<ReturnType<typeof createStudent>>;
let doctor: Awaited<ReturnType<typeof createSessionDoctor>>;
beforeAll(async () => {
	student = await createStudent();
	doctor = await createSessionDoctor();
});

describe("matriz de permisos (FR-026)", () => {
	it("sin sesión responde 401 en cada ruta nueva", async () => {
		for (const [method, path] of [...ADMIN_ROUTES, ...NOTIFICATION_ROUTES]) {
			expect((await call(method, path)).status, `${method} ${path}`).toBe(401);
		}
	});

	it("estudiante y médico reciben 403 sin datos, antes de validar la entrada", async () => {
		for (const cookie of [student.cookie, doctor.cookie]) {
			for (const [method, path] of ADMIN_ROUTES) {
				const response = await call(method, path, cookie);
				expect(response.status, `${method} ${path}`).toBe(403);
				expect(Object.keys(await json(response))).toEqual(["error"]);
			}
		}
	});

	it("una notificación ajena responde como una inexistente y no cambia", async () => {
		const id = crypto.randomUUID();
		await env.DB.prepare("INSERT INTO notificacion (id, usuario_id, type, data, created_at) VALUES (?, ?, 'appointment_reminder', '{}', ?)")
			.bind(id, student.id, Date.now())
			.run();
		const foreign = await call("POST", `/me/notifications/${id}/read`, doctor.cookie);
		const missing = await call("POST", `/me/notifications/${crypto.randomUUID()}/read`, doctor.cookie);
		expect(foreign.status).toBe(404);
		expect(await json<ApiErrorBody>(foreign)).toEqual(await json<ApiErrorBody>(missing));
		expect(await row("SELECT read_at FROM notificacion WHERE id = ?", id)).toEqual({ read_at: null });
	});
});
