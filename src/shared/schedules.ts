/** Formas de respuesta de la gestión de horarios (contracts/schedules.openapi.yaml). */
import type { AffectedAppointment, BlockState, Specialty } from "./appointments";
import type { Shift } from "./slots";

export interface Room {
	id: string;
	name: string;
	location: string;
}

export interface ScheduleCatalogs {
	doctors: { id: string; fullName: string; active: boolean; specialty: Specialty & { weekdays: number[]; opensAt: string; closesAt: string } }[];
	rooms: Room[];
}

export interface Schedule {
	id: string;
	doctorId: string;
	roomId: string;
	weekdays: number[];
	shift: Shift;
	startTime: string;
	endTime: string;
	validFrom: string;
	validTo: string;
	version: number;
}

export interface AgendaBlock {
	id: string;
	startsAt: number;
	state: BlockState;
	closureReason: string | null;
	appointment: AffectedAppointment | null;
}

export interface Closure {
	id: string;
	doctorId: string | null;
	doctorName: string | null;
	startsAt: number;
	endsAt: number;
	reason: string;
}
