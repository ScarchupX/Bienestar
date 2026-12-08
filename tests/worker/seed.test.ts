import { env } from "cloudflare:workers";
import { buildClinicalSeed, DEMO_ATTENTIONS, DEMO_DOCTORS, DEMO_TODAY_PER_DOCTOR } from "../../scripts/clinical-seed";
import { describe, expect, it } from "vitest";
import seedSql from "../../seed/seed.sql?raw";
import { DEMO_PASSWORDS } from "../../seed/seed-data";
import { verifyPassword } from "../../src/worker/services/password";

async function applySeed() {
	const statements = seedSql
		.split("\n")
		.filter((line) => line.startsWith("INSERT"))
		.map((line) => env.DB.prepare(line));
	await env.DB.batch(statements);
}

describe("seed/seed.sql (R16)", () => {
	it("se aplica dos veces sin errores (INSERT idempotentes) y deja 15 usuarios activados", async () => {
		await applySeed();
		await applySeed();
		const row = await env.DB.prepare(
			"SELECT COUNT(*) AS total, SUM(activated_at IS NOT NULL) AS activated FROM usuario WHERE email LIKE '%.demo@unsch.edu.pe'",
		).first<{ total: number; activated: number }>();
		expect(row).toEqual({ total: 15, activated: 15 });
		const bookable = await env.DB.prepare("SELECT COUNT(*) AS n FROM especialidad WHERE bookable = 1").first<{ n: number }>();
		expect(bookable?.n).toBe(4);
	});

	it("las contraseñas demo verifican con el mismo algoritmo que el login", async () => {
		await applySeed();
		for (const [email, password] of [
			["admin.demo@unsch.edu.pe", DEMO_PASSWORDS.admin],
			["medico.general.demo@unsch.edu.pe", DEMO_PASSWORDS.doctor],
			["estudiante1.demo@unsch.edu.pe", DEMO_PASSWORDS.student],
		] as const) {
			const user = await env.DB.prepare(
				"SELECT password_hash AS hash, password_salt AS salt, password_iterations AS iterations FROM usuario WHERE email = ?",
			)
				.bind(email)
				.first<{ hash: string; salt: string; iterations: number }>();
			expect(await verifyPassword(password, user!)).toBe(true);
		}
	});
});

/** Las plantillas de horario que crea seed-schedule.sql, necesarias para la semilla clínica. */
async function applyScheduleTemplates() {
	await env.DB.batch(
		DEMO_DOCTORS.map((doctor) =>
			env.DB.prepare(
				`INSERT OR IGNORE INTO horario_atencion (id, medico_id, consultorio_id, weekdays, shift, start_minute, end_minute,
					valid_from_at, valid_to_at, generated_until_at, version, created_at, created_by, updated_at)
				 VALUES (?, ?, ?, 63, 'morning', 480, 720, 0, 9999999999999, 0, 1, 0, 'usr-admin-demo', 0)`,
			).bind(doctor.schedule, doctor.id, doctor.room),
		),
	);
}

/** Las citas Atendidas de seed-schedule.sql que la semilla clínica completa. */
async function applyAttendedAppointments() {
	for (const [index, attention] of DEMO_ATTENTIONS.filter((item) => item.appointment).entries()) {
		const startsAt = Date.now() - (60 + index) * 86_400_000;
		await env.DB.batch([
			env.DB.prepare(
				`INSERT OR IGNORE INTO bloque_horario (id, horario_id, medico_id, consultorio_id, starts_at, ends_at, status)
				 VALUES (?1, ?2, ?3, ?4, ?5, ?5 + 1800000, 'open')`,
			).bind(`blk-${attention.appointment}`, attention.doctor.schedule, attention.doctor.id, attention.doctor.room, startsAt),
			env.DB.prepare(
				`INSERT OR IGNORE INTO cita (id, code, estudiante_id, medico_id, especialidad_id, bloque_id, consultorio_id, starts_at, ends_at,
					status, rules_accepted_at, version, created_at, updated_at)
				 SELECT ?1, ?1, ?2, b.medico_id, m.especialidad_id, b.id, b.consultorio_id, b.starts_at, b.ends_at, 'attended', 0, 1, 0, 0
				 FROM bloque_horario b JOIN medico m ON m.usuario_id = b.medico_id WHERE b.id = ?3`,
			).bind(attention.appointment, `usr-estudiante-${attention.student}`, `blk-${attention.appointment}`),
		]);
	}
}

describe("semilla clínica (research R14)", () => {
	it("deja historiales ficticios con receta, descanso, antecedentes y contadores coherentes", async () => {
		await applySeed();
		await applyScheduleTemplates();
		await applyAttendedAppointments();
		const statements = buildClinicalSeed(Date.now());
		// Aplicarla dos veces no duplica nada.
		for (const statement of [...statements, ...statements]) await env.DB.prepare(statement).run();

		const count = (sql: string) => env.DB.prepare(sql).first();
		expect(await count("SELECT COUNT(*) AS n FROM consulta WHERE estudiante_id = 'usr-estudiante-1'")).toEqual({ n: 3 });
		expect(await count("SELECT COUNT(*) AS n FROM consulta WHERE estudiante_id <> 'usr-estudiante-1'")).toEqual({ n: 2 });
		expect(
			await count(`SELECT (SELECT COUNT(*) FROM receta) AS recetas, (SELECT COUNT(*) FROM descanso_medico) AS descansos,
				(SELECT COUNT(*) FROM diagnostico) AS diagnosticos, (SELECT COUNT(*) FROM detalle_receta) AS items,
				(SELECT COUNT(*) FROM antecedente WHERE updated_by IS NOT NULL) AS antecedentes`),
		).toEqual({ recetas: 3, descansos: 1, diagnosticos: 5, items: 4, antecedentes: 2 });
		// Ningún número guardado supera a su contador: la siguiente emisión no choca.
		expect(
			await count(`SELECT
				(SELECT MAX(CAST(substr(code, -5) AS INTEGER)) FROM receta) <= (SELECT MAX(last_number) FROM contador_clinico WHERE kind = 'R') AS r,
				(SELECT MAX(CAST(substr(code, -5) AS INTEGER)) FROM descanso_medico) <= (SELECT MAX(last_number) FROM contador_clinico WHERE kind = 'DM') AS d`),
		).toEqual({ r: 1, d: 1 });
		// FR-037: todo texto clínico se declara ficticio y solo hay cuentas demo.
		expect(
			await count(`SELECT COUNT(*) AS n FROM consulta k JOIN tratamiento t ON t.consulta_id = k.id JOIN usuario u ON u.id = k.estudiante_id
				WHERE instr(k.symptoms, 'ficticio') = 0 OR instr(k.observations, 'ficticia') = 0 OR instr(t.instructions, 'ficticia') = 0
					OR u.email NOT LIKE '%.demo@unsch.edu.pe'`),
		).toEqual({ n: 0 });
	});

	it("deja citas de hoy para cada médico, medicamentos y el contador utilizable", async () => {
		await applySeed();
		await applyScheduleTemplates();
		for (const statement of buildClinicalSeed(Date.now())) await env.DB.prepare(statement).run();

		const today = await env.DB.prepare("SELECT COUNT(*) AS n, COUNT(DISTINCT code) AS codes FROM cita WHERE id LIKE 'cit-hoy-%'").first();
		const total = DEMO_DOCTORS.length * DEMO_TODAY_PER_DOCTOR;
		expect(today).toEqual({ n: total, codes: total });
		const counter = await env.DB.prepare("SELECT MAX(last_number) AS n FROM contador_cita").first<{ n: number }>();
		expect(counter!.n).toBeGreaterThanOrEqual(total);
		const now = Date.now();
		const stock = await env.DB.prepare(
			`SELECT
				(SELECT COUNT(*) FROM medicamento m WHERE (SELECT COALESCE(SUM(quantity), 0) FROM lote_medicamento l
					WHERE l.medicamento_id = m.id AND l.expires_at > ?1) <= m.min_stock) AS low,
				(SELECT COUNT(*) FROM lote_medicamento WHERE quantity > 0 AND expires_at <= ?1) AS expired,
				(SELECT COUNT(*) FROM lote_medicamento WHERE quantity > 0 AND expires_at > ?1 AND expires_at < ?1 + 90 * 86400000) AS expiring,
				(SELECT COUNT(*) FROM lote_medicamento l WHERE l.quantity <> (SELECT COALESCE(SUM(quantity), 0)
					FROM movimiento_inventario v WHERE v.lote_id = l.id)) AS unbalanced`,
		)
			.bind(now)
			.first<{ low: number; expired: number; expiring: number; unbalanced: number }>();
		expect(stock!.low).toBeGreaterThan(0);
		expect(stock).toMatchObject({ expired: 1, expiring: 1, unbalanced: 0 });
	});
});
