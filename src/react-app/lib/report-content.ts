/** Totales, gráficos y filas de cada reporte, iguales en pantalla y en impresión (SC-007). */
import { APPOINTMENT_STATUSES, APPOINTMENT_STATUS_LABELS } from "@shared/appointments";
import { formatDate, formatDateTime } from "@shared/datetime";
import { PENALTY_STATUSES, PENALTY_STATUS_LABELS } from "@shared/penalties";
import {
	ABSENCE_TOTAL_LABELS,
	PENALTY_TOTAL_LABELS,
	SANCTIONED_LABEL,
	type NamedTotal,
	type ReportKind,
	type Reports,
} from "@shared/reports";

export interface ReportContent {
	totals: [label: string, value: number][];
	charts: { title: string; items: NamedTotal[] }[];
	headers: string[];
	rows: (string | number)[][];
}

const BUILDERS: { [K in ReportKind]: (data: Reports[K]) => ReportContent } = {
	appointments: (data) => ({
		totals: [["Citas", data.total], ...APPOINTMENT_STATUSES.map((s): [string, number] => [APPOINTMENT_STATUS_LABELS[s], data.byStatus[s]])],
		charts: [
			{
				title: "Citas por estado",
				items: APPOINTMENT_STATUSES.map((s) => ({ name: APPOINTMENT_STATUS_LABELS[s], total: data.byStatus[s] })),
			},
			{ title: "Citas por especialidad", items: data.bySpecialty },
			{ title: "Citas por médico", items: data.byDoctor },
		],
		headers: ["Código de cita", "Fecha", "Especialidad", "Médico", "Estado"],
		rows: data.rows.map((r) => [r.code, formatDateTime(r.startsAt), r.specialty, r.doctor, APPOINTMENT_STATUS_LABELS[r.status]]),
	}),
	absences: (data) => ({
		totals: [
			...Object.entries(ABSENCE_TOTAL_LABELS).map(([key, label]): [string, number] => [
				label,
				data.absences[key as keyof typeof ABSENCE_TOTAL_LABELS],
			]),
			...PENALTY_STATUSES.map((s): [string, number] => [PENALTY_TOTAL_LABELS[s], data.penaltiesByStatus[s]]),
			[SANCTIONED_LABEL, data.students],
		],
		charts: [
			{
				title: "Inasistencias por situación",
				items: (["pending", "countable", "justified", "untracked"] as const).map((key) => ({
					name: ABSENCE_TOTAL_LABELS[key],
					total: data.absences[key],
				})),
			},
			{
				title: "Penalidades por estado",
				items: PENALTY_STATUSES.map((s) => ({ name: PENALTY_STATUS_LABELS[s], total: data.penaltiesByStatus[s] })),
			},
		],
		headers: ["Código de estudiante", "Estudiante", "Días", "Inicio", "Fin", "Estado"],
		rows: data.rows.map((r) => [
			r.studentCode,
			r.fullName,
			r.days,
			formatDate(r.startsAt),
			formatDate(r.endsAt - 1),
			PENALTY_STATUS_LABELS[r.status],
		]),
	}),
	consumption: (data) => ({
		totals: [
			["Unidades dispensadas", data.rows.reduce((sum, r) => sum + r.dispensed, 0)],
			["Unidades dadas de baja", data.rows.reduce((sum, r) => sum + r.writtenOff, 0)],
		],
		charts: [
			{ title: "Unidades dispensadas por medicamento", items: data.rows.map((r) => ({ name: `${r.name} (${r.code})`, total: r.dispensed })) },
		],
		headers: ["Código", "Medicamento", "Presentación", "Dispensadas", "Dadas de baja"],
		rows: data.rows.map((r) => [r.code, r.name, r.presentation, r.dispensed, r.writtenOff]),
	}),
};

export function reportContent<K extends ReportKind>(kind: K, data: Reports[K]): ReportContent {
	return BUILDERS[kind](data);
}
