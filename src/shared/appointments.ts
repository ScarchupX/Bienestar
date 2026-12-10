/** Citas médicas: estados, reglamento y formas de respuesta de la API (feature 002). */

export const APPOINTMENT_STATUSES = ["scheduled", "attended", "cancelled", "no_show", "reschedule_required"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
	scheduled: "Programada",
	attended: "Atendida",
	cancelled: "Cancelada",
	no_show: "Inasistencia",
	reschedule_required: "Reprogramación requerida",
};

/** Estados que ocupan un bloque (RN08). */
export const OCCUPYING_STATUSES = ["scheduled", "attended", "no_show"] as const;

/** RN05: límite informativo de cancelaciones por ciclo académico. */
export const CANCELLATION_LIMIT = 2;

export const URGENCY_NOTICE = "Tópico de Urgencias: atención las 24 horas, todos los días, sin cita.";

/** Texto único del reglamento (RN02, RN04, RN06, RN09, RN11; FR-016, FR-034). */
export const REGULATION: { title: string; text: string }[] = [
	{ title: "Cancelación oportuna", text: "Cancela o reprograma con al menos 24 horas de anticipación." },
	{ title: "Inasistencia", text: "2 inasistencias injustificadas suspenden la reserva por 30 días calendario." },
	{ title: "Tolerancia", text: "La tolerancia de llegada es de 10 minutos." },
	{ title: "Justificación", text: "Justifica tu inasistencia con documentos en un máximo de 48 horas." },
	{ title: "Identificación", text: "Preséntate con tu carné universitario y tu DNI." },
	{ title: "Atención gratuita", text: "La atención en Bienestar Universitario es gratuita." },
];

/** Un motivo escrito a mano puede traer punto final; la frase que lo contiene ya pone el suyo. */
export function withoutFinalDot(text: string | null | undefined): string {
	return (text ?? "").trim().replace(/\.+$/, "");
}

export interface PenaltyInfo {
	reason: string;
	endsAt: number;
}

export interface AppointmentActions {
	canCancel: boolean;
	canReschedule: boolean;
	canPrintTicket: boolean;
	wouldBeLate: boolean;
	cancellationsThisCycle: number;
	blockedByPenalty: PenaltyInfo | null;
}

export type HistoryType = "booked" | "rescheduled" | "cancelled" | "reschedule_required";

export interface AppointmentHistoryEntry {
	type: HistoryType;
	occurredAt: number;
	fromStartsAt: number | null;
	toStartsAt: number | null;
	late: boolean;
}

export interface Appointment {
	id: string;
	code: string;
	status: AppointmentStatus;
	specialty: { id: string; name: string };
	doctor: { id: string; fullName: string; initials: string; licenseNumber: string };
	room: string;
	startsAt: number;
	endsAt: number;
	reason: string | null;
	rescheduled: boolean;
	pendingRecord: boolean;
	/** Inasistencia justificada o perdonada; nunca viaja el motivo (FR-007a). */
	justified: boolean;
	dbuReason: string | null;
	cancellation: { at: number; reason: string; late: boolean } | null;
	version: number;
	actions: AppointmentActions;
	history?: AppointmentHistoryEntry[];
}

export type AppointmentTab = "all" | "scheduled" | "attended" | "cancelled";

export interface AppointmentList {
	items: Appointment[];
	meta: { page: number; pageSize: number; total: number; totalPages: number };
	counts: Record<AppointmentTab, number>;
	kpis: {
		total: number;
		upcoming: number;
		nextStartsAt: number | null;
		attendedThisYear: number;
		noShows: number;
		hasActivePenalty: boolean;
	};
}

export interface StudentDashboard {
	cycle: string;
	kpis: { scheduled: number; attended: number; cancellations: number; cancellationLimit: number; activePenalties: number };
	nextAppointment: Appointment | null;
	needsReschedule: Appointment[];
	penalty: PenaltyInfo | null;
}

export interface Specialty {
	id: string;
	name: string;
	description: string;
	scheduleInfo: string;
	bookable: boolean;
}

export interface DoctorCardData {
	id: string;
	fullName: string;
	initials: string;
	licenseNumber: string;
	shifts: ("morning" | "afternoon")[];
	rooms: string[];
}

export type SpecialtyWithDoctors = Specialty & { doctors: DoctorCardData[] };

export type BlockState = "available" | "occupied" | "unavailable";

export interface AvailabilityBlock {
	id: string;
	startsAt: number;
	endsAt: number;
	shift: "morning" | "afternoon";
	state: BlockState;
	room: string;
	lateNotice: boolean;
}

export interface AvailabilityDay {
	date: string;
	state: "open" | "full" | "none";
	freeCount: number;
	blocks: AvailabilityBlock[];
}

export interface Availability {
	month: { available: number; occupied: number };
	days: AvailabilityDay[];
	penalty?: PenaltyInfo | null;
}

/** Cita que provoca un conflicto de reserva (error.appointment). */
export interface ConflictAppointment {
	id: string;
	code: string;
	specialty: string;
	startsAt: number;
	status: AppointmentStatus;
}

/** Cita afectada por una operación de la DBU. Nunca incluye el motivo de consulta (FR-037). */
export interface AffectedAppointment {
	id: string;
	code: string;
	studentName: string;
	studentCode: string;
	startsAt: number;
}
