/** SC-008 / RNF02: panel y reportes con un año de citas, y la tarea de 15 minutos con volumen (research R9). */
import { utcToLimaParts } from "@shared/datetime";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { scheduled } from "../../src/worker/scheduled";
import { apiFetch, seedCatalogs } from "./helpers";
import { createAdmin, createDoctor, insertTemplate, row } from "./schedule-helpers";

const APPOINTMENTS = 25_000;
const STUDENTS = 500;
const HALF_HOUR = 1_800_000;
/** Plan gratuito: consultas D1 por invocación. */
const QUERY_LIMIT = 50;

let admin: Awaited<ReturnType<typeof createAdmin>>;
let period: string;

beforeAll(async () => {
	await seedCatalogs();
	admin = await createAdmin();
	const run = (query: string, ...params: unknown[]) =>
		env.DB.prepare(query)
			.bind(...params)
			.run();
	const sequence = (limit: number) => `WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < ${limit - 1})`;
	await run(
		`${sequence(STUDENTS)} INSERT INTO usuario (id, email, role, status, first_names, last_names, dni, search_text, created_at, updated_at)
		 SELECT 'perf-' || i, 'perf' || i || '@unsch.edu.pe', 'student', 'active', 'Nombre ' || i, 'Carga', printf('9%07d', i), 'carga', 0, 0 FROM n`,
	);
	await run(
		`INSERT INTO estudiante (usuario_id, student_code, escuela_profesional_id)
		 SELECT id, printf('8%07d', CAST(substr(id, 6) AS INTEGER)), 'esc-sistemas' FROM usuario WHERE id LIKE 'perf-%'`,
	);

	// Dos médicos, la mitad de las citas cada uno, en los últimos nueve meses.
	const end = Math.floor(Date.now() / HALF_HOUR) * HALF_HOUR - 3 * 86_400_000;
	for (const [index, doctor] of [await createDoctor(), await createDoctor()].entries()) {
		await run(
			`${sequence(APPOINTMENTS / 2)} INSERT INTO bloque_horario (id, horario_id, medico_id, consultorio_id, starts_at, ends_at, status)
			 SELECT 'b${index}-' || i, ?1, ?2, ?3, ?4 - i * ${HALF_HOUR}, ?4 - i * ${HALF_HOUR} + ${HALF_HOUR}, 'open' FROM n`,
			await insertTemplate(doctor, { deactivated: true }),
			doctor.id,
			doctor.roomId,
			end,
		);
	}
	await run(
		`INSERT INTO cita (id, code, estudiante_id, medico_id, especialidad_id, bloque_id, consultorio_id, starts_at, ends_at,
			status, rules_accepted_at, version, created_at, updated_at)
		 SELECT 'c-' || b.id, 'C-PERF-' || b.id, 'perf-' || ((b.rowid + (b.id LIKE 'b1-%')) % ${STUDENTS}), b.medico_id, m.especialidad_id, b.id, b.consultorio_id,
			b.starts_at, b.ends_at, CASE WHEN b.rowid % 10 = 0 THEN 'no_show' ELSE 'attended' END, 0, 1, 0, 0
		 FROM bloque_horario b JOIN medico m ON m.usuario_id = b.medico_id`,
	);
	const days = (ms: number) => utcToLimaParts(ms).date;
	period = `from=${days(Date.now() - 360 * 86_400_000)}&to=${days(Date.now())}`;
}, 120_000);

async function time(path: string): Promise<{ ms: number; body: string }> {
	const started = performance.now();
	const response = await apiFetch(path, { cookie: admin.cookie });
	expect(response.status).toBe(200);
	const body = await response.text();
	return { ms: performance.now() - started, body };
}

describe("rendimiento de la DBU", () => {
	it("el panel responde en menos de 2,5 s", async () => {
		expect((await time("/admin/dashboard")).ms).toBeLessThan(2_500);
	});

	it("el reporte de un año de citas y su CSV se generan en menos de 5 s", async () => {
		const report = await time(`/admin/reports/appointments?${period}`);
		expect((JSON.parse(report.body) as { total: number }).total).toBe(APPOINTMENTS);
		const csv = await time(`/admin/reports/appointments?${period}&format=csv`);
		expect(csv.body.split("\r\n")).toHaveLength(APPOINTMENTS + 2);
		console.info(`reporte ${Math.round(report.ms)} ms, CSV ${Math.round(csv.ms)} ms`);
		expect(report.ms).toBeLessThan(5_000);
		expect(csv.ms).toBeLessThan(5_000);
	}, 30_000);

	it("la tarea de 15 minutos no pasa del límite de consultas del plan", async () => {
		// 40 citas desde dentro de 23 horas: avisos de reserva en la cola y las primeras con recordatorio.
		const doctor = await createDoctor();
		const start = Math.ceil((Date.now() + 23 * 2 * HALF_HOUR) / HALF_HOUR) * HALF_HOUR;
		const scheduleId = await insertTemplate(doctor, { deactivated: true });
		await env.DB.prepare(
			`WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 39)
			 INSERT INTO bloque_horario (id, horario_id, medico_id, consultorio_id, starts_at, ends_at, status)
			 SELECT 'f-' || i, ?1, ?2, ?3, ?4 + i * ${HALF_HOUR}, ?4 + (i + 1) * ${HALF_HOUR}, 'open' FROM n`,
		)
			.bind(scheduleId, doctor.id, doctor.roomId, start)
			.run();
		await env.DB.prepare(
			`INSERT INTO cita (id, code, estudiante_id, medico_id, especialidad_id, bloque_id, consultorio_id, starts_at, ends_at,
				status, rules_accepted_at, version, created_at, updated_at)
			 SELECT 'c-' || b.id, 'C-F-' || b.id, 'perf-' || (100 + substr(b.id, 3)), b.medico_id, m.especialidad_id, b.id, b.consultorio_id,
				b.starts_at, b.ends_at, 'scheduled', 0, 1, 0, 0
			 FROM bloque_horario b JOIN medico m ON m.usuario_id = b.medico_id WHERE b.id LIKE 'f-%'`,
		).run();
		// Todas las faltas antiguas quedan por marcar.
		await env.DB.prepare("UPDATE control_inasistencia SET enabled_at = 0").run();
		await env.DB.prepare("UPDATE cita SET status = 'scheduled' WHERE id = 'c-b0-0'").run();

		let queries = 0;
		const DB = new Proxy(env.DB, {
			get(target, key) {
				if (key === "prepare") queries += 1;
				const value = Reflect.get(target, key) as unknown;
				return typeof value === "function" ? (value.bind(target) as unknown) : value;
			},
		});
		await scheduled({ cron: "*/15 * * * *", scheduledTime: Date.now() }, { ...env, DB });
		expect(queries).toBeGreaterThan(0);
		expect(queries).toBeLessThanOrEqual(QUERY_LIMIT);
		console.info(`tarea de 15 minutos: ${queries} consultas`);
		expect(await row("SELECT COUNT(*) AS n FROM notificacion WHERE type = 'appointment_reminder'")).not.toEqual({ n: 0 });
	});
});
