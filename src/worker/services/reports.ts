/** Reportes: la misma función alimenta pantalla, CSV e impresión (CU-16; FR-022 a FR-025; research R9). */
import { APPOINTMENT_STATUSES, APPOINTMENT_STATUS_LABELS, type AppointmentStatus } from "@shared/appointments";
import { toCsv, type CsvCell } from "@shared/csv";
import { addLimaDays, formatDate, limaToUtc } from "@shared/datetime";
import { PENALTY_STATUS_LABELS, type PenaltyStatus } from "@shared/penalties";
import {
	ABSENCE_TOTAL_LABELS,
	PENALTY_TOTAL_LABELS,
	SANCTIONED_LABEL,
	type AbsenceReport,
	type AppointmentReport,
	type ConsumptionReport,
	type NamedTotal,
} from "@shared/reports";
import type { AppointmentReportQuery, ReportQuery } from "@shared/schemas/dbu";
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";
import { effectiveStatus } from "./penalties";

/** Periodo en hora de Lima, con el día final incluido. */
function within(column: SQL, { from, to }: ReportQuery): SQL {
	return sql`${column} >= ${limaToUtc(from)} AND ${column} < ${limaToUtc(addLimaDays(to, 1))}`;
}

const filename = (name: string, { from, to }: ReportQuery) => `${name}_${from}_${to}.csv`;

// shortcut: estos CSV se arman en memoria; si crecen más de la CPU del plan, concatenar en SQL como el de citas.
const file = (name: string, query: ReportQuery, rows: CsvCell[][]) => ({ filename: filename(name, query), body: toCsv(rows) });

function totalsBy<T>(rows: T[], key: (row: T) => string, name: (row: T) => string): NamedTotal[] {
	const totals = new Map<string, NamedTotal>();
	for (const row of rows) {
		const entry = totals.get(key(row));
		if (entry) entry.total += 1;
		else totals.set(key(row), { name: name(row), total: 1 });
	}
	return [...totals.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "es"));
}

function appointmentFilter(query: AppointmentReportQuery): SQL {
	return sql`${within(sql`c.starts_at`, query)}
		${query.specialtyId ? sql`AND c.especialidad_id = ${query.specialtyId}` : sql``}
		${query.doctorId ? sql`AND c.medico_id = ${query.doctorId}` : sql``}
		${query.status ? sql`AND c.status = ${query.status}` : sql``}`;
}

export async function appointmentReport(db: Db, query: AppointmentReportQuery): Promise<AppointmentReport> {
	const found = await db.all<AppointmentReport["rows"][number] & { doctorId: string }>(sql`
		SELECT c.code AS code, c.starts_at AS startsAt, e.name AS specialty, u.first_names || ' ' || u.last_names AS doctor,
			c.status AS status, c.medico_id AS doctorId
		FROM cita c JOIN especialidad e ON e.id = c.especialidad_id JOIN usuario u ON u.id = c.medico_id
		WHERE ${appointmentFilter(query)}
		ORDER BY c.starts_at, c.code`);
	const byStatus = Object.fromEntries(APPOINTMENT_STATUSES.map((status) => [status, 0])) as Record<AppointmentStatus, number>;
	for (const row of found) byStatus[row.status] += 1;
	return {
		total: found.length,
		byStatus,
		bySpecialty: totalsBy(
			found,
			(row) => row.specialty,
			(row) => row.specialty,
		),
		byDoctor: totalsBy(
			found,
			(row) => row.doctorId,
			(row) => row.doctor,
		),
		rows: found.map(({ code, startsAt, specialty, doctor, status }) => ({ code, startsAt, specialty, doctor, status })),
	};
}

/** La misma regla que `toCsv` (comillas y fórmulas), en SQL. */
function sqlCell(column: SQL): SQL {
	const safe = sql`(CASE WHEN substr(${column}, 1, 1) IN ('=', '+', '-', '@', char(9), char(13)) THEN char(39) ELSE '' END || ${column})`;
	return sql`(CASE WHEN instr(${safe}, ',') OR instr(${safe}, '"') OR instr(${safe}, char(13)) OR instr(${safe}, char(10))
		THEN '"' || replace(${safe}, '"', '""') || '"' ELSE ${safe} END)`;
}

/**
 * Un año real (~25 000 citas) no cabe en la CPU del plan si se arma en el Worker (research R9): SQLite
 * devuelve el texto ya formado, un trozo por mes. Lima es UTC-5 todo el año.
 */
// shortcut: la pantalla y la impresión aún cargan todas las filas; paginarlas si un año real excede la CPU.
export async function appointmentCsv(db: Db, query: AppointmentReportQuery) {
	const local = sql`c.starts_at / 1000 - 18000, 'unixepoch'`;
	const status = sql.join(
		APPOINTMENT_STATUSES.map((value) => sql`WHEN ${value} THEN ${APPOINTMENT_STATUS_LABELS[value]}`),
		sql` `,
	);
	const chunks = await db.all<{ lines: string }>(sql`
		SELECT group_concat(line, char(13, 10) ORDER BY startsAt, code) AS lines
		FROM (
			SELECT strftime('%Y-%m', ${local}) AS month, c.starts_at AS startsAt, c.code AS code,
				${sqlCell(sql`c.code`)} || ',' || strftime('%d/%m/%Y %H:%M', ${local}) || ',' || ${sqlCell(sql`e.name`)} || ',' ||
				${sqlCell(sql`u.first_names || ' ' || u.last_names`)} || ',' || CASE c.status ${status} END AS line
			FROM cita c JOIN especialidad e ON e.id = c.especialidad_id JOIN usuario u ON u.id = c.medico_id
			WHERE ${appointmentFilter(query)}
		)
		GROUP BY month ORDER BY month`);
	const header = toCsv([["Código de cita", "Fecha", "Especialidad", "Médico", "Estado"]]);
	return { filename: filename("citas", query), body: header + chunks.map((chunk) => `${chunk.lines}\r\n`).join("") };
}

export async function absenceReport(db: Db, query: ReportQuery, now: number): Promise<AbsenceReport> {
	const [[absences], penalties] = await Promise.all([
		db.all<AbsenceReport["absences"]>(sql`
			SELECT COUNT(*) AS total,
				COUNT(*) FILTER (WHERE i.state = 'pending') AS pending,
				COUNT(*) FILTER (WHERE i.state = 'countable') AS countable,
				COUNT(*) FILTER (WHERE i.state IN ('justified', 'forgiven')) AS justified,
				COUNT(*) FILTER (WHERE i.cita_id IS NULL) AS untracked
			FROM cita c LEFT JOIN inasistencia i ON i.cita_id = c.id
			WHERE c.status = 'no_show' AND ${within(sql`c.starts_at`, query)} AND (i.cita_id IS NULL OR i.state <> 'undone')`),
		db.all<AbsenceReport["rows"][number] & { studentId: string }>(sql`
			SELECT e.student_code AS studentCode, u.first_names || ' ' || u.last_names AS fullName, p.days AS days,
				p.starts_at AS startsAt, p.ends_at AS endsAt, ${effectiveStatus(now)} AS status, p.estudiante_id AS studentId
			FROM penalidad p JOIN estudiante e ON e.usuario_id = p.estudiante_id JOIN usuario u ON u.id = p.estudiante_id
			WHERE ${within(sql`p.starts_at`, query)}
			ORDER BY p.starts_at, e.student_code`),
	]);
	const penaltiesByStatus: Record<PenaltyStatus, number> = { active: 0, completed: 0, revoked: 0 };
	for (const row of penalties) penaltiesByStatus[row.status] += 1;
	return {
		absences: absences!,
		penaltiesByStatus,
		students: new Set(penalties.map((row) => row.studentId)).size,
		rows: penalties.map(({ studentCode, fullName, days, startsAt, endsAt, status }) => ({
			studentCode,
			fullName,
			days,
			startsAt,
			endsAt,
			status,
		})),
	};
}

export async function absenceCsv(db: Db, query: ReportQuery, now: number) {
	const report = await absenceReport(db, query, now);
	return file("inasistencias", query, [
		...Object.entries(ABSENCE_TOTAL_LABELS).map(([key, label]) => [label, report.absences[key as keyof typeof ABSENCE_TOTAL_LABELS]]),
		...Object.entries(PENALTY_TOTAL_LABELS).map(([key, label]) => [label, report.penaltiesByStatus[key as PenaltyStatus]]),
		[SANCTIONED_LABEL, report.students],
		[],
		["Código de estudiante", "Estudiante", "Días", "Inicio", "Fin", "Estado"],
		...report.rows.map((row) => [
			row.studentCode,
			row.fullName,
			row.days,
			formatDate(row.startsAt),
			formatDate(row.endsAt - 1),
			PENALTY_STATUS_LABELS[row.status],
		]),
	]);
}

export async function consumptionReport(db: Db, query: ReportQuery): Promise<ConsumptionReport> {
	const rows = await db.all<ConsumptionReport["rows"][number]>(sql`
		SELECT m.code AS code, m.name AS name, m.presentation AS presentation,
			COALESCE(-SUM(v.quantity) FILTER (WHERE v.type = 'dispense'), 0) AS dispensed,
			COALESCE(-SUM(v.quantity) FILTER (WHERE v.type = 'writeoff'), 0) AS writtenOff
		FROM movimiento_inventario v JOIN medicamento m ON m.id = v.medicamento_id
		WHERE v.type IN ('dispense', 'writeoff') AND ${within(sql`v.created_at`, query)}
		GROUP BY m.id ORDER BY m.name, m.code`);
	return { rows };
}

export async function consumptionCsv(db: Db, query: ReportQuery) {
	const { rows } = await consumptionReport(db, query);
	return file("consumo", query, [
		["Código", "Medicamento", "Presentación", "Dispensadas", "Dadas de baja"],
		...rows.map((row) => [row.code, row.name, row.presentation, row.dispensed, row.writtenOff]),
	]);
}
