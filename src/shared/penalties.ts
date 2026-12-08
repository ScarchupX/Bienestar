/** Penalidades e inasistencias (feature 004; RN03, RN04). */
import { addLimaDays, limaToUtc, utcToLimaParts } from "./datetime";

export const PENALTY_DAYS = 30;
export const PENALTY_REASON = "2 inasistencias injustificadas";
export const UNDO_REVOKE_REASON = "Revocación automática: el médico deshizo una de las inasistencias.";

export const PENALTY_STATUSES = ["active", "completed", "revoked"] as const;
export type PenaltyStatus = (typeof PENALTY_STATUSES)[number];
export const PENALTY_STATUS_LABELS: Record<PenaltyStatus, string> = {
	active: "Activa",
	completed: "Cumplida",
	revoked: "Revocada",
};

/** Ciclo `AAAA-1` (enero–julio) o `AAAA-2` (agosto–diciembre) según la fecha en Lima (FR-002). */
export function cycleOf(ms: number): string {
	const { year, month } = utcToLimaParts(ms);
	return `${year}-${month <= 7 ? 1 : 2}`;
}

/** Fin exclusivo: los 30 días se cuentan desde el día siguiente a `startsAt` (FR-002). */
export function penaltyEnd(startsAt: number): number {
	return limaToUtc(addLimaDays(utcToLimaParts(startsAt).date, PENALTY_DAYS + 1));
}

interface PenaltyStudent {
	fullName: string;
	studentCode: string;
}

/** Penalidad tal como la ve el administrador (contracts/penalties.md). */
export interface AdminPenalty {
	id: string;
	student: PenaltyStudent;
	/** Citas de origen; vacío en las anteriores a la feature 004. */
	appointments: { code: string; specialty: string; startsAt: number }[];
	reason: string;
	days: number;
	startsAt: number;
	endsAt: number;
	status: PenaltyStatus;
	revocation: { at: number; by: string; reason: string } | null;
}

export interface AdminPenaltyList {
	counts: Record<PenaltyStatus | "total", number>;
	items: AdminPenalty[];
	meta: { page: number; pageSize: number; total: number; totalPages: number };
}

/** Falta que aún no sancionó ni fue justificada (FR-001a). */
export interface AdminAbsence {
	appointmentId: string;
	code: string;
	student: PenaltyStudent;
	specialty: string;
	doctor: string;
	startsAt: number;
	state: "pending" | "countable";
}

export interface AdminAbsenceList {
	items: AdminAbsence[];
	meta: { page: number; pageSize: number; total: number; totalPages: number };
}
