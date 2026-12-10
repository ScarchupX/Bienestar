/** Citas simuladas. Datos ficticios. */
import type { Appointment, AppointmentList } from "@shared/appointments";

export const IN_THREE_DAYS = Date.now() + 3 * 86_400_000;

export function appointment(over: Partial<Appointment> = {}): Appointment {
	return {
		id: "cit-1",
		code: "C-2026-00001",
		status: "scheduled",
		specialty: { id: "esp-medicina", name: "Medicina General" },
		doctor: { id: "m1", fullName: "Carlos Mendoza Prueba", initials: "MP", licenseNumber: "10001" },
		room: "Consultorio 1",
		startsAt: Date.UTC(2027, 0, 11, 13),
		endsAt: Date.UTC(2027, 0, 11, 13, 30),
		reason: "Control general",
		rescheduled: false,
		pendingRecord: false,
		justified: false,
		dbuReason: null,
		cancellation: null,
		version: 1,
		actions: {
			canCancel: true,
			canReschedule: true,
			canPrintTicket: true,
			wouldBeLate: false,
			cancellationsThisCycle: 0,
			blockedByPenalty: null,
		},
		...over,
	};
}

const closed = { canCancel: false, canReschedule: false, canPrintTicket: false, wouldBeLate: false, cancellationsThisCycle: 1, blockedByPenalty: null };

export const CANCELLED = appointment({
	id: "cit-2",
	code: "C-2026-00002",
	status: "cancelled",
	cancellation: { at: Date.UTC(2026, 2, 14, 15), reason: "Cruce con un examen parcial", late: false },
	actions: closed,
});

export function appointmentList(items: Appointment[], over: Partial<AppointmentList> = {}): AppointmentList {
	return {
		items,
		meta: { page: 1, pageSize: 10, total: items.length, totalPages: items.length ? 1 : 0 },
		counts: { all: items.length, scheduled: 1, attended: 3, cancelled: 1 },
		kpis: { total: 5, upcoming: 1, nextStartsAt: IN_THREE_DAYS, attendedThisYear: 3, noShows: 0, hasActivePenalty: false },
		...over,
	};
}
