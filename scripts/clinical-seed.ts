/**
 * SQL de demostración de la atención médica (research R14): medicamentos, citas de hoy para cada
 * médico e historiales con recetas, con fechas relativas a `now`. Todo es ficticio; nunca aplicar en
 * producción.
 * Requiere haber cargado antes seed.sql y seed-schedule.sql.
 */
import { DAY_MS, limaToUtc, utcToLimaParts } from "../src/shared/datetime";

type Value = string | number | null;

const quote = (value: Value) => (value === null ? "NULL" : typeof value === "number" ? String(value) : `'${value.replaceAll("'", "''")}'`);

function insert(table: string, row: Record<string, Value>): string {
	return `INSERT OR IGNORE INTO ${table} (${Object.keys(row).join(", ")}) VALUES (${Object.values(row).map(quote).join(", ")});`;
}

const HALF_HOUR = 30 * 60_000;

export const DEMO_DOCTORS = [
	{ id: "usr-medico-general", schedule: "hor-demo-medicina-m", room: "con-medicina" },
	{ id: "usr-medico-odontologia", schedule: "hor-demo-odontologia", room: "con-odontologia" },
	{ id: "usr-medico-psicologia", schedule: "hor-demo-psicologia", room: "con-psicologia" },
	{ id: "usr-medico-nutricion", schedule: "hor-demo-nutricion", room: "con-nutricion" },
] as const;

/** Nombre, presentación, stock, mínimo y días hasta el vencimiento. */
const MEDICATIONS: [string, string, number, number, number][] = [
	["Paracetamol 500 mg", "Tableta", 480, 100, 400],
	["Ibuprofeno 400 mg", "Tableta", 260, 80, 380],
	["Amoxicilina 500 mg", "Cápsula", 150, 60, 300],
	["Azitromicina 500 mg", "Tableta", 12, 30, 240],
	["Loratadina 10 mg", "Tableta", 200, 50, 500],
	["Omeprazol 20 mg", "Cápsula", 90, 40, 365],
	["Sales de rehidratación oral", "Sobre", 25, 50, 200],
	["Clorfenamina 4 mg", "Tableta", 0, 20, 220],
	["Naproxeno 550 mg", "Tableta", 75, 30, 45],
	["Hioscina 10 mg", "Tableta", 60, 20, 310],
	["Sulfato ferroso 300 mg", "Tableta", 120, 40, 450],
	["Metronidazol 500 mg", "Tableta", 40, 20, -5],
];

export const DEMO_TODAY_PER_DOCTOR = 4;

interface DemoAttention {
	/** Cita Atendida de la semilla de horarios; sin ella se crea una `daysAgo` días atrás a las 13:00. */
	appointment?: string;
	doctor: (typeof DEMO_DOCTORS)[number];
	student: number;
	daysAgo?: number;
	symptoms: string;
	code: string;
	instructions: string;
	/** Medicamento (posición en `MEDICATIONS`) y cantidad. */
	items?: [number, number][];
	rest?: boolean;
}

const [GENERAL, DENTISTRY] = DEMO_DOCTORS;

export const DEMO_ATTENTIONS: DemoAttention[] = [
	{
		appointment: "cit-demo-1",
		doctor: DENTISTRY,
		student: 1,
		symptoms: "Sensibilidad dental al frío (caso ficticio).",
		code: "K02.9",
		instructions: "Higiene bucal tres veces al día (indicación ficticia).",
	},
	{
		doctor: GENERAL,
		student: 1,
		daysAgo: 40,
		symptoms: "Congestión nasal y estornudos desde hace dos días (caso ficticio).",
		code: "J00",
		instructions: "Reposo relativo y líquidos abundantes (indicación ficticia).",
		items: [
			[1, 9],
			[5, 5],
		],
	},
	{
		doctor: GENERAL,
		student: 1,
		daysAgo: 7,
		symptoms: "Dolor de garganta y fiebre desde ayer (caso ficticio).",
		code: "J02.9",
		instructions: "Reposo por un día y control si persiste la fiebre (indicación ficticia).",
		rest: true,
	},
	{
		appointment: "cit-demo-4",
		doctor: GENERAL,
		student: 2,
		symptoms: "Dolor de cabeza al final del día (caso ficticio).",
		code: "G44.2",
		instructions: "Pausas durante el estudio e hidratación (indicación ficticia).",
		items: [[2, 6]],
	},
	{
		doctor: GENERAL,
		student: 3,
		daysAgo: 14,
		symptoms: "Malestar digestivo leve (caso ficticio).",
		code: "A09",
		instructions: "Dieta blanda y rehidratación (indicación ficticia).",
		items: [[7, 4]],
	},
];

const MINUTE = 60_000;

function pastAppointment(attention: DemoAttention, id: string, startsAt: number, now: number): string[] {
	const { doctor } = attention;
	const { year } = utcToLimaParts(now);
	return [
		insert("bloque_horario", {
			id: `blk-${id}`,
			horario_id: doctor.schedule,
			medico_id: doctor.id,
			consultorio_id: doctor.room,
			starts_at: startsAt,
			ends_at: startsAt + HALF_HOUR,
			status: "open",
		}),
		`INSERT INTO contador_cita (year, last_number) VALUES (${year}, 1) ON CONFLICT(year) DO UPDATE SET last_number = last_number + 1;`,
		`INSERT OR IGNORE INTO cita (id, code, estudiante_id, medico_id, especialidad_id, bloque_id, consultorio_id, starts_at, ends_at, status, reason, rules_accepted_at, arrived_at, version, created_at, updated_at) SELECT '${id}', 'C-${year}-' || printf('%05d', (SELECT last_number FROM contador_cita WHERE year = ${year})), 'usr-estudiante-${attention.student}', b.medico_id, m.especialidad_id, b.id, b.consultorio_id, b.starts_at, b.ends_at, 'attended', 'Consulta de demostración', b.starts_at - ${DAY_MS}, b.starts_at, 1, b.starts_at - ${DAY_MS}, b.starts_at FROM bloque_horario b JOIN medico m ON m.usuario_id = b.medico_id WHERE b.id = 'blk-${id}';`,
	];
}

/** Número correlativo de receta (`R`) o de descanso (`DM`); `code` es la expresión SQL que lo usa. */
function nextNumber(kind: "R" | "DM", year: number) {
	return {
		bump: `INSERT INTO contador_clinico (kind, year, last_number) VALUES ('${kind}', ${year}, 1) ON CONFLICT(kind, year) DO UPDATE SET last_number = last_number + 1;`,
		code: `'${kind}-${year}-' || printf('%05d', (SELECT last_number FROM contador_clinico WHERE kind = '${kind}' AND year = ${year}))`,
	};
}

function history(now: number): string[] {
	const { date } = utcToLimaParts(now);
	return DEMO_ATTENTIONS.flatMap((attention, index) => {
		const n = index + 1;
		const id = `con-demo-${n}`;
		const appointmentId = attention.appointment ?? `cit-hist-${n}`;
		const lines: string[] = [];
		if (!attention.appointment) {
			// 13:00, entre los turnos de la semilla de horarios: no choca con sus bloques.
			const startsAt = limaToUtc(date, 13 * 60) - attention.daysAgo! * DAY_MS;
			lines.push(...pastAppointment(attention, appointmentId, startsAt, now));
		}
		// Todo parte de la cita: si no existe, no se inserta nada.
		const fromConsultation = `FROM consulta k WHERE k.id = '${id}'`;
		const registered = `k.registered_at`;
		const { year } = utcToLimaParts(now - (attention.daysAgo ?? 0) * DAY_MS);
		lines.push(
			`INSERT OR IGNORE INTO consulta (id, cita_id, estudiante_id, medico_id, appointment_starts_at, registered_at, late_record, symptoms, observations) SELECT '${id}', id, estudiante_id, medico_id, starts_at, starts_at + ${20 * MINUTE}, 0, ${quote(attention.symptoms)}, 'Evolución favorable esperada (observación ficticia).' FROM cita WHERE id = '${appointmentId}' AND status = 'attended';`,
			`INSERT OR IGNORE INTO signos_vitales (consulta_id, bp_systolic, bp_diastolic, heart_rate, temperature_tenths) SELECT k.id, 110, 70, 76, 368 ${fromConsultation};`,
			`INSERT OR IGNORE INTO diagnostico (consulta_id, rank, code, description, type) SELECT k.id, 'primary', c.code, c.description, 'definitive' FROM consulta k, codigo_cie10 c WHERE k.id = '${id}' AND c.code = '${attention.code}';`,
			`INSERT OR IGNORE INTO tratamiento (consulta_id, instructions, duration_days) SELECT k.id, ${quote(attention.instructions)}, 3 ${fromConsultation};`,
		);
		if (attention.items) {
			const number = nextNumber("R", year);
			lines.push(
				number.bump,
				`INSERT OR IGNORE INTO receta (id, code, consulta_id, estudiante_id, medico_id, kind, issued_at) SELECT 'rec-demo-${n}', ${number.code}, k.id, k.estudiante_id, k.medico_id, 'primary', ${registered} ${fromConsultation};`,
				...attention.items.map(
					([medication, quantity], position) =>
						`INSERT OR IGNORE INTO detalle_receta (receta_id, position, medicamento_id, medication_name, presentation, dose, frequency, duration, quantity) SELECT r.id, ${position + 1}, m.id, m.name, m.presentation, '1 unidad', 'cada 8 horas', '3 días', ${quantity} FROM receta r, medicamento m WHERE r.id = 'rec-demo-${n}' AND m.id = 'med-demo-${medication}';`,
				),
			);
		}
		if (attention.rest) {
			const number = nextNumber("DM", year);
			const start = limaToUtc(utcToLimaParts(now - attention.daysAgo! * DAY_MS).date);
			lines.push(
				number.bump,
				`INSERT OR IGNORE INTO descanso_medico (id, code, consulta_id, starts_at, ends_at, issued_at) SELECT 'des-demo-${n}', ${number.code}, k.id, ${start}, ${start + DAY_MS}, ${registered} ${fromConsultation};`,
			);
		}
		return lines;
	});
}

const ANTECEDENTS = [
	{ student: 1, blood: "O+", allergies: "Penicilina (dato ficticio)", risk: "low", vaccination: "complete" },
	{ student: 2, blood: "A+", allergies: "Ninguna conocida (dato ficticio)", risk: "moderate", vaccination: "incomplete" },
];

export function buildClinicalSeed(now: number): string[] {
	const { date, year } = utcToLimaParts(now);
	const dayStart = limaToUtc(date);
	// Dos antes y dos después de la hora actual, siempre dentro del día de hoy.
	const base = Math.min(Math.max(Math.floor(now / HALF_HOUR) * HALF_HOUR, dayStart + 4 * HALF_HOUR), dayStart + DAY_MS - 4 * HALF_HOUR);
	const times = [-2, -1, 1, 2].map((step) => base + step * HALF_HOUR);

	const lines: string[] = MEDICATIONS.flatMap(([name, presentation, stock, minStock, days], index) => {
		const id = `med-demo-${index + 1}`;
		const header = insert("medicamento", {
			id,
			code: `MED-${String(index + 1).padStart(3, "0")}`,
			name,
			presentation,
			// Las existencias están en los lotes (feature 004).
			stock: 0,
			min_stock: minStock,
			lot: "",
			expires_at: 0,
		});
		if (stock === 0) return [header];
		const lot = `lot-demo-${index + 1}`;
		return [
			header,
			insert("lote_medicamento", {
				id: lot,
				medicamento_id: id,
				number: `L-DEMO-${index + 1}`,
				quantity: stock,
				expires_at: dayStart + days * DAY_MS,
				created_at: now,
			}),
			// Desde el lote: si la semilla ya se aplicó sobre una base migrada, no se repite el ingreso.
			`INSERT OR IGNORE INTO movimiento_inventario (id, medicamento_id, lote_id, type, quantity, balance, created_at) SELECT 'mov-demo-${index + 1}', medicamento_id, id, 'in', ${stock}, ${stock}, ${now} FROM lote_medicamento WHERE id = '${lot}';`,
		];
	});

	DEMO_DOCTORS.forEach((doctor, doctorIndex) => {
		times.forEach((startsAt, slot) => {
			const id = `cit-hoy-${date}-${doctorIndex}-${slot}`;
			// Estudiantes 5 a 9: sin citas en la semilla de horarios y sin cruces entre médicos.
			const student = `usr-estudiante-${5 + ((doctorIndex + slot) % 5)}`;
			lines.push(
				insert("bloque_horario", {
					id: `blk-hoy-${doctorIndex}-${startsAt}`,
					horario_id: doctor.schedule,
					medico_id: doctor.id,
					consultorio_id: doctor.room,
					starts_at: startsAt,
					ends_at: startsAt + HALF_HOUR,
					status: "open",
				}),
				`INSERT INTO contador_cita (year, last_number) VALUES (${year}, 1) ON CONFLICT(year) DO UPDATE SET last_number = last_number + 1;`,
				`INSERT OR IGNORE INTO cita (id, code, estudiante_id, medico_id, especialidad_id, bloque_id, consultorio_id, starts_at, ends_at, status, reason, rules_accepted_at, version, created_at, updated_at) SELECT '${id}', 'C-${year}-' || printf('%05d', (SELECT last_number FROM contador_cita WHERE year = ${year})), '${student}', b.medico_id, m.especialidad_id, b.id, b.consultorio_id, b.starts_at, b.ends_at, 'scheduled', 'Control programado', ${now}, 1, ${now}, ${now} FROM bloque_horario b JOIN medico m ON m.usuario_id = b.medico_id WHERE b.medico_id = '${doctor.id}' AND b.starts_at = ${startsAt} AND b.retired_at IS NULL;`,
			);
		});
	});
	lines.push(
		...history(now),
		...ANTECEDENTS.map(
			(item) =>
				`UPDATE antecedente SET blood_type = '${item.blood}', allergies = ${quote(item.allergies)}, clinical_risk = '${item.risk}', vaccination = '${item.vaccination}', version = 2, updated_at = ${now}, updated_by = '${GENERAL.id}' WHERE estudiante_id = 'usr-estudiante-${item.student}' AND version = 1;`,
		),
	);
	return lines;
}
