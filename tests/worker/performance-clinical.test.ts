/** SC-009 / RNF02: agenda, búsqueda e historial con volumen entre 15 000 cuentas. */
import { limaDateOf } from "@shared/clinical";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { getDay, listWaiting } from "../../src/worker/services/agenda";
import { getRecord } from "../../src/worker/services/clinical-record";
import { searchPatients } from "../../src/worker/services/patients";
import { createSessionDoctor, type SessionDoctor } from "./clinical-helpers";
import { apiFetch, seedCatalogs } from "./helpers";
import { insertTemplate } from "./schedule-helpers";

const BUDGET_MS = 500;
const ACCOUNTS = 15_000;
const PATIENTS = 500;
const HISTORY = 200;
/** El estudiante con el historial largo. */
const STUDENT = "perf-1";

let doctor: SessionDoctor;

beforeAll(async () => {
	await seedCatalogs();
	doctor = await createSessionDoctor();
	const scheduleId = await insertTemplate(doctor, { deactivated: true });
	const run = (query: string, ...params: unknown[]) =>
		env.DB.prepare(query)
			.bind(...params)
			.run();
	await run(
		`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${ACCOUNTS})
		 INSERT INTO usuario (id, email, role, status, first_names, last_names, dni, search_text, created_at, updated_at)
		 SELECT 'perf-' || i, 'perf' || i || '@unsch.edu.pe', 'student', 'active', 'Nombre ' || i, 'Apellido' || (i % 500) || ' Carga',
		        printf('9%07d', i), 'apellido' || (i % 500) || ' carga nombre ' || i, 0, 0 FROM n`,
	);
	await run(
		`INSERT INTO estudiante (usuario_id, student_code, escuela_profesional_id)
		 SELECT id, printf('8%07d', CAST(substr(id, 6) AS INTEGER)), 'esc-sistemas' FROM usuario WHERE id LIKE 'perf-%'`,
	);
	// Una atención por paciente y, además, el historial largo del primero.
	const start = Math.floor(Date.now() / 1_800_000) * 1_800_000 - 30 * 86_400_000;
	await run(
		`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${PATIENTS + HISTORY})
		 INSERT INTO bloque_horario (id, horario_id, medico_id, consultorio_id, starts_at, ends_at, status)
		 SELECT 'b-' || i, ?1, ?2, ?3, ?4 - i * 1800000, ?4 - i * 1800000 + 1800000, 'open' FROM n`,
		scheduleId,
		doctor.id,
		doctor.roomId,
		start,
	);
	await run(
		`INSERT INTO cita (id, code, estudiante_id, medico_id, especialidad_id, bloque_id, consultorio_id, starts_at, ends_at,
			status, rules_accepted_at, version, created_at, updated_at)
		 SELECT 'c-' || n, 'C-PERF-' || n, CASE WHEN n <= ${PATIENTS} THEN 'perf-' || n ELSE '${STUDENT}' END, b.medico_id,
			m.especialidad_id, b.id, b.consultorio_id, b.starts_at, b.ends_at, 'attended', 0, 1, 0, 0
		 FROM (SELECT *, CAST(substr(id, 3) AS INTEGER) AS n FROM bloque_horario WHERE id LIKE 'b-%') b
		 JOIN medico m ON m.usuario_id = b.medico_id`,
	);
	await run(
		`INSERT INTO consulta (id, cita_id, estudiante_id, medico_id, appointment_starts_at, registered_at, late_record, symptoms, observations)
		 SELECT 'k-' || id, id, estudiante_id, medico_id, starts_at, starts_at, 0, 'Síntoma ficticio', 'Observación ficticia'
		 FROM cita WHERE id LIKE 'c-%'`,
	);
}, 120_000);

/** Ejecuta un servicio anotando sus consultas a la base y las filas que lee cada una. */
async function measure(work: (db: ReturnType<typeof getDb>) => Promise<unknown>) {
	const executed: { query: string; params: unknown[] }[] = [];
	const DB = {
		prepare(query: string) {
			const entry = { query, params: [] as unknown[] };
			executed.push(entry);
			const statement = env.DB.prepare(query);
			return Object.assign(statement, {
				bind: (...params: unknown[]) => {
					entry.params = params;
					return env.DB.prepare(query).bind(...params);
				},
			});
		},
	} as unknown as D1Database;
	await work(getDb({ DB }));
	let rowsRead = 0;
	for (const { query, params } of executed) {
		const { meta } = await env.DB.prepare(query)
			.bind(...params)
			.all();
		rowsRead += meta.rows_read;
	}
	return { queries: executed.length, rowsRead };
}

async function p95(path: string): Promise<number> {
	const times: number[] = [];
	for (let index = 0; index < 20; index += 1) {
		const started = performance.now();
		const response = await apiFetch(path, { cookie: doctor.cookie });
		expect(response.status).toBe(200);
		await response.text();
		times.push(performance.now() - started);
	}
	return times.sort((a, b) => a - b)[18]!;
}

describe("rendimiento clínico", () => {
	it("la búsqueda parte de los pacientes del médico y no de todas las cuentas", async () => {
		const one = await measure((db) => searchPatients(db, doctor.id, "nombre 1", Date.now()));
		const all = await measure((db) => searchPatients(db, doctor.id, "", Date.now()));
		expect(all.queries).toBe(one.queries);
		expect(all.rowsRead).toBeGreaterThan(0);
		expect(all.rowsRead).toBeLessThan(ACCOUNTS);
	});

	it("el historial y la agenda usan un número fijo de consultas", async () => {
		const options = { page: 1, doctorId: doctor.id, now: Date.now() };
		const long = await measure((db) => getRecord(db, STUDENT, options));
		const short = await measure((db) => getRecord(db, "perf-2", options));
		expect(long.queries).toBe(short.queries);
		const today = limaDateOf(Date.now());
		const day = await measure((db) => Promise.all([getDay(db, doctor.id, today, Date.now()), listWaiting(db, doctor.id, Date.now())]));
		expect(day.queries).toBeLessThanOrEqual(4);
	});

	it.each([
		["agenda del día", "/doctor/agenda"],
		["lista de espera", "/doctor/waiting"],
		["búsqueda de pacientes", "/doctor/patients?q=carga"],
		["historial largo", `/doctor/patients/${STUDENT}/record`],
	])("%s responde en menos de 500 ms (p95)", async (_label, path) => {
		expect(await p95(path)).toBeLessThan(BUDGET_MS);
	});
});
