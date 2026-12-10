/** Reportes de la DBU (FR-022 a FR-025). Sin datos clínicos. */
import type { AppointmentStatus } from "./appointments";
import type { PenaltyStatus } from "./penalties";

export const REPORT_KINDS = ["appointments", "absences", "consumption"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export const REPORT_TITLES: Record<ReportKind, string> = {
	appointments: "Reporte de citas",
	absences: "Reporte de inasistencias y sanciones",
	consumption: "Reporte de consumo de medicamentos",
};

export interface NamedTotal {
	name: string;
	total: number;
}

/** Las filas no llevan datos del estudiante (FR-025). */
export interface AppointmentReport {
	total: number;
	byStatus: Record<AppointmentStatus, number>;
	bySpecialty: NamedTotal[];
	byDoctor: NamedTotal[];
	rows: { code: string; startsAt: number; specialty: string; doctor: string; status: AppointmentStatus }[];
}

export const ABSENCE_TOTAL_LABELS = {
	total: "Inasistencias",
	pending: "Por confirmar",
	countable: "Computables",
	justified: "Justificadas",
	untracked: "Sin control",
} as const;

export const PENALTY_TOTAL_LABELS: Record<PenaltyStatus, string> = {
	active: "Penalidades activas",
	completed: "Penalidades cumplidas",
	revoked: "Penalidades revocadas",
};

export const SANCTIONED_LABEL = "Estudiantes sancionados";

/** El padrón no lleva especialidad (FR-025). */
export interface AbsenceReport {
	absences: Record<keyof typeof ABSENCE_TOTAL_LABELS, number>;
	penaltiesByStatus: Record<PenaltyStatus, number>;
	students: number;
	rows: { studentCode: string; fullName: string; days: number; startsAt: number; endsAt: number; status: PenaltyStatus }[];
}

export interface ConsumptionReport {
	rows: { code: string; name: string; presentation: string; dispensed: number; writtenOff: number }[];
}

export interface Reports {
	appointments: AppointmentReport;
	absences: AbsenceReport;
	consumption: ConsumptionReport;
}
