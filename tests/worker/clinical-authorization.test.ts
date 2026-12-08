/** Matriz de permisos clínicos (FR-033, contracts/README.md): rol y recurso. */
import type { ApiErrorBody } from "@shared/errors";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { auditRows, createSessionDoctor, insertConsultation, waitingPatient, type SessionDoctor } from "./clinical-helpers";
import { createApp } from "../../src/worker/app";
import { apiFetch, json } from "./helpers";
import { createAdmin, createStudent, row } from "./schedule-helpers";

const TAB = "11111111-1111-4111-8111-111111111111";

interface Context {
	appointmentId: string;
	certificateId: string;
	consultationId: string;
	prescriptionId: string;
	studentId: string;
}

interface ClinicalRoute {
	method: "GET" | "POST" | "PUT";
	path: (context: Context) => string;
	/** Rol que puede usarla. */
	role: "doctor" | "student";
	/** Respuesta para otro usuario del mismo rol; sin valor si la ruta solo devuelve lo propio. */
	foreign?: 403 | 404;
	body?: unknown;
}

const appointmentPost = (suffix: string): ClinicalRoute => ({
	method: "POST",
	path: ({ appointmentId }) => `/doctor/appointments/${appointmentId}/${suffix}`,
	role: "doctor",
	foreign: 404,
});

export const CLINICAL_ROUTES: ClinicalRoute[] = [
	{ method: "GET", path: () => "/doctor/agenda", role: "doctor" },
	{ method: "GET", path: () => "/doctor/agenda/week", role: "doctor" },
	{ method: "GET", path: () => "/doctor/waiting", role: "doctor" },
	appointmentPost("arrival"),
	appointmentPost("arrival/undo"),
	appointmentPost("no-show"),
	appointmentPost("no-show/undo"),
	{ method: "GET", path: () => "/doctor/clinical-catalogs", role: "doctor" },
	{ method: "GET", path: ({ appointmentId }) => `/doctor/appointments/${appointmentId}/attention`, role: "doctor", foreign: 404 },
	{
		method: "PUT",
		path: ({ appointmentId }) => `/doctor/appointments/${appointmentId}/draft`,
		role: "doctor",
		foreign: 404,
		body: { content: {}, version: 0, editorId: TAB },
	},
	{
		method: "POST",
		path: ({ appointmentId }) => `/doctor/appointments/${appointmentId}/consultation`,
		role: "doctor",
		foreign: 404,
		body: {
			symptoms: "x",
			observations: "x",
			primaryDiagnosis: { code: "J00", type: "definitive" },
			draftVersion: 0,
			editorId: TAB,
		},
	},
	{ method: "GET", path: ({ certificateId }) => `/doctor/rest-certificates/${certificateId}`, role: "doctor", foreign: 403 },
	{ method: "GET", path: () => "/doctor/patients", role: "doctor" },
	{ method: "GET", path: ({ studentId }) => `/doctor/patients/${studentId}/record`, role: "doctor", foreign: 403 },
	{ method: "GET", path: () => "/me/clinical-record", role: "student" },
	{ method: "GET", path: () => "/me/prescriptions", role: "student" },
	{ method: "GET", path: ({ prescriptionId }) => `/me/prescriptions/${prescriptionId}`, role: "student", foreign: 403 },
	{ method: "GET", path: ({ certificateId }) => `/me/rest-certificates/${certificateId}`, role: "student", foreign: 403 },
	{ method: "GET", path: ({ consultationId }) => `/doctor/consultations/${consultationId}`, role: "doctor", foreign: 403 },
	{
		method: "POST",
		path: ({ consultationId }) => `/doctor/consultations/${consultationId}/prescriptions`,
		role: "doctor",
		foreign: 403,
		body: { requestId: TAB, items: [{ medicationId: "m", dose: "1", frequency: "1", duration: "1", quantity: 1 }] },
	},
	{ method: "GET", path: ({ prescriptionId }) => `/doctor/prescriptions/${prescriptionId}`, role: "doctor", foreign: 403 },
	{
		method: "POST",
		path: ({ prescriptionId }) => `/doctor/prescriptions/${prescriptionId}/annul`,
		role: "doctor",
		foreign: 403,
		body: { reason: "Motivo de prueba" },
	},
	{
		method: "POST",
		path: ({ consultationId }) => `/doctor/consultations/${consultationId}/addenda`,
		role: "doctor",
		foreign: 403,
		body: { text: "Adenda de prueba" },
	},
	{
		method: "PUT",
		path: ({ studentId }) => `/doctor/patients/${studentId}/antecedents`,
		role: "doctor",
		foreign: 403,
		body: { bloodType: "O+", allergies: null, clinicalRisk: null, riskNote: null, vaccination: null, vaccinationNote: null, version: 1 },
	},
];

let owner: SessionDoctor;
let otherDoctor: SessionDoctor;
let student: Awaited<ReturnType<typeof createStudent>>;
let admin: Awaited<ReturnType<typeof createAdmin>>;
let context: Context;

beforeAll(async () => {
	const waiting = await waitingPatient();
	owner = waiting.doctor;
	// Constancia de otra consulta del mismo médico, para el caso de recurso ajeno.
	const done = await waitingPatient(owner);
	const consultationId = await insertConsultation(done.appointment.id);
	await env.DB.prepare("INSERT INTO descanso_medico VALUES ('des-perm', 'DM-2000-00001', ?, 0, 86400000, 0)").bind(consultationId).run();
	await env.DB.prepare(
		`INSERT INTO receta (id, code, consulta_id, estudiante_id, medico_id, kind, issued_at)
		 VALUES ('rec-perm', 'R-2000-00001', ?, ?, ?, 'primary', ?)`,
	)
		.bind(consultationId, done.student.id, owner.id, Date.now())
		.run();
	context = {
		appointmentId: waiting.appointment.id,
		studentId: waiting.student.id,
		certificateId: "des-perm",
		consultationId,
		prescriptionId: "rec-perm",
	};
	otherDoctor = await createSessionDoctor();
	student = await createStudent();
	admin = await createAdmin();
});

const call = (route: ClinicalRoute, cookie?: string) =>
	apiFetch(route.path(context), { method: route.method, body: route.body, cookie });

const cases = CLINICAL_ROUTES.map((route) => [`${route.method} ${route.path({ appointmentId: ":id", studentId: ":studentId", certificateId: ":id", consultationId: ":id", prescriptionId: ":id" })}`, route] as const);

describe.each(cases)("%s", (_name, route) => {
	it("sin sesión → 401", async () => {
		expect((await call(route)).status).toBe(401);
	});

	it("otro rol → 403 CLINICAL_ACCESS_DENIED y queda auditado", async () => {
		const others = route.role === "doctor" ? [student, admin] : [owner, admin];
		// El dueño de los recursos sí puede; los demás roles, no.
		for (const user of others) {
			const before = (await auditRows(user.id)).length;
			const response = await call(route, user.cookie);
			expect(response.status).toBe(403);
			expect((await json<ApiErrorBody>(response)).error.code).toBe("CLINICAL_ACCESS_DENIED");
			expect((await auditRows(user.id)).slice(before)).toMatchObject([{ action: "denied" }]);
		}
	});

	it.skipIf(!route.foreign)("recurso ajeno → rechazado sin cambios", async () => {
		const snapshot = () =>
			row(
				`SELECT status, arrived_at, version, (SELECT count(*) FROM receta) AS recetas, (SELECT count(*) FROM adenda) AS adendas,
					(SELECT sum(version) FROM antecedente) AS antecedentes,
					(SELECT count(*) FROM receta WHERE annulled_at IS NOT NULL) AS anuladas
				FROM cita WHERE id = ?`,
				context.appointmentId,
			);
		const before = await snapshot();
		const user = route.role === "doctor" ? otherDoctor : student;
		const denials = (await auditRows(user.id)).length;
		expect((await call(route, user.cookie)).status).toBe(route.foreign);
		expect(await snapshot()).toEqual(before);
		// Todo lo que expone datos clínicos deja constancia del intento (FR-029, research R3).
		if (/attention|draft|consultation|certificates|prescriptions|patients/.test(route.path(context))) {
			expect((await auditRows(user.id)).slice(denials)).toMatchObject([{ action: "denied" }]);
			expect(await row("SELECT 1 AS n FROM borrador_consulta WHERE cita_id = ?", context.appointmentId)).toBeNull();
		}
	});
});

describe("un estudiante frente al expediente de otro (SC-005)", () => {
	it("recibe lo mismo que para un identificador inexistente, sin datos", async () => {
		for (const [kind, id] of [
			["prescriptions", context.prescriptionId],
			["rest-certificates", context.certificateId],
		]) {
			const foreign = await apiFetch(`/me/${kind}/${id}`, { cookie: student.cookie });
			const missing = await apiFetch(`/me/${kind}/no-existe`, { cookie: student.cookie });
			expect([foreign.status, missing.status]).toEqual([403, 403]);
			expect(await foreign.json()).toEqual(await missing.json());
		}
		// El historial propio nunca incluye lo ajeno.
		const mine = await json<{ consultations: unknown[] }>(await apiFetch("/me/clinical-record", { cookie: student.cookie }));
		expect(mine.consultations).toEqual([]);
		const own = await json<{ items: unknown[] }>(await apiFetch("/me/prescriptions", { cookie: student.cookie }));
		expect(own.items).toEqual([]);
	});
});

describe("historial de quien no es paciente (SC-005)", () => {
	it("responde lo mismo que un estudiante inexistente", async () => {
		const foreign = await apiFetch(`/doctor/patients/${context.studentId}/record`, { cookie: otherDoctor.cookie });
		const missing = await apiFetch("/doctor/patients/no-existe/record", { cookie: otherDoctor.cookie });
		expect([foreign.status, missing.status]).toEqual([403, 403]);
		expect(await foreign.json()).toEqual(await missing.json());
	});
});

describe("las rutas clínicas de la API", () => {
	// Rutas registradas de verdad, sin los middlewares de la app (método ALL).
	const registered = [
		...new Set(
			createApp()
				.routes.filter((route) => route.method !== "ALL")
				.map((route) => `${route.method} ${route.path.replace("/api/v1", "")}`),
		),
	];
	const clinical =
		/ \/(doctor\/|me\/(clinical-record|prescriptions|rest-certificates))/;
	const shape = (path: string) => path.replace(/:\w+/g, ":x");

	it("están todas en la tabla de esta prueba (matriz de FR-033)", () => {
		const params = { appointmentId: ":x", studentId: ":x", certificateId: ":x", consultationId: ":x", prescriptionId: ":x" };
		const tested = new Set(CLINICAL_ROUTES.map((route) => `${route.method} ${route.path(params)}`));
		const found = registered.filter((route) => clinical.test(route)).map(shape);
		expect(found.length).toBeGreaterThan(20);
		expect(found.filter((route) => !tested.has(route))).toEqual([]);
	});

	it("ninguna modifica ni borra una consulta guardada (SC-006)", () => {
		expect(registered.filter((route) => /^(PUT|PATCH|DELETE) .*consultation/.test(route))).toEqual([]);
	});
});
