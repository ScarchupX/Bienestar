/** Agenda del médico y pacientes en espera (CU-09; FR-001, FR-002, FR-006). */
import type { AppointmentStatus } from "@shared/appointments";
import {
	deadlineAfter,
	isSameLimaDay,
	limaDateOf,
	noShowAllowedAt,
	type AgendaDay,
	type AgendaSlot,
	type AgendaWeek,
	type DoctorAppointment,
} from "@shared/clinical";
import { addLimaDays, limaToUtc, limaWeekStart } from "@shared/datetime";
import { initialsOf } from "@shared/roles";
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";

interface Row {
	id: string;
	code: string;
	status: AppointmentStatus;
	startsAt: number;
	studentId: string;
	firstNames: string;
	lastNames: string;
	studentCode: string;
	reason: string | null;
	arrivedAt: number | null;
	arrivalLate: number;
	noShowAt: number | null;
	hasConsultation: number;
	systemAbsence: number;
}

function toDoctorAppointment(row: Row, now: number): DoctorAppointment {
	const scheduled = row.status === "scheduled";
	const arrived = row.arrivedAt !== null;
	const hasConsultation = row.hasConsultation === 1;
	const inWindow = limaDateOf(now) >= limaDateOf(row.startsAt) && now < deadlineAfter(row.startsAt);
	const pending = scheduled && !arrived;
	const waiting = scheduled && arrived && !hasConsultation;
	return {
		id: row.id,
		code: row.code,
		status: row.status,
		startsAt: row.startsAt,
		student: {
			id: row.studentId,
			fullName: `${row.firstNames} ${row.lastNames}`,
			initials: initialsOf(row.firstNames, row.lastNames),
			studentCode: row.studentCode,
		},
		reason: scheduled || row.status === "attended" ? row.reason : null,
		arrivedAt: row.arrivedAt,
		lateRecord: row.arrivalLate === 1,
		overdue: waiting && now >= deadlineAfter(row.startsAt),
		hasConsultation,
		actions: {
			canMarkArrival: pending && inWindow,
			canUndoArrival: waiting && isSameLimaDay(row.arrivedAt!, now),
			canMarkNoShow: pending && now >= noShowAllowedAt(row.startsAt) && now < deadlineAfter(row.startsAt),
			noShowAllowedAt: pending ? noShowAllowedAt(row.startsAt) : null,
			canUndoNoShow: row.status === "no_show" && row.noShowAt !== null && isSameLimaDay(row.noShowAt, now) && row.systemAbsence !== 1,
			canAttend: waiting,
		},
	};
}

/** Citas del médico que cumplen la condición (alias `c`), por hora. */
export async function doctorAppointments(db: Db, doctorId: string, condition: SQL, now: number): Promise<DoctorAppointment[]> {
	const rows = await db.all<Row>(sql`
		SELECT c.id AS id, c.code AS code, c.status AS status, c.starts_at AS startsAt, c.estudiante_id AS studentId,
			u.first_names AS firstNames, u.last_names AS lastNames, e.student_code AS studentCode, c.reason AS reason,
			c.arrived_at AS arrivedAt, c.arrival_late AS arrivalLate, c.no_show_at AS noShowAt,
			EXISTS (SELECT 1 FROM consulta k WHERE k.cita_id = c.id) AS hasConsultation,
			EXISTS (SELECT 1 FROM inasistencia i WHERE i.cita_id = c.id AND i.origin = 'system') AS systemAbsence
		FROM cita c
		JOIN estudiante e ON e.usuario_id = c.estudiante_id
		JOIN usuario u ON u.id = c.estudiante_id
		WHERE c.medico_id = ${doctorId} AND ${condition}
		ORDER BY c.starts_at, c.code`);
	return rows.map((row) => toDoctorAppointment(row, now));
}

const OCCUPYING: AppointmentStatus[] = ["scheduled", "attended", "no_show"];

/** Horarios del médico entre dos instantes, en orden (2 consultas, sea un día o una semana). */
async function slotsBetween(db: Db, doctorId: string, from: number, to: number, now: number): Promise<AgendaSlot[]> {
	const blocks = await db.all<{ startsAt: number; endsAt: number; status: string; closureReason: string | null }>(sql`
		SELECT b.starts_at AS startsAt, b.ends_at AS endsAt, b.status AS status, x.reason AS closureReason
		FROM bloque_horario b LEFT JOIN cierre_horario x ON x.id = b.cierre_id
		WHERE b.medico_id = ${doctorId} AND b.retired_at IS NULL AND b.starts_at >= ${from} AND b.starts_at < ${to}`);
	const appointments = await doctorAppointments(db, doctorId, sql`c.starts_at >= ${from} AND c.starts_at < ${to}`, now);

	const slots = new Map<number, AgendaSlot>();
	const slotAt = (startsAt: number, endsAt = startsAt + 30 * 60_000) => {
		let slot = slots.get(startsAt);
		if (!slot) {
			slot = { startsAt, endsAt, state: "free", closureReason: null, appointments: [] };
			slots.set(startsAt, slot);
		}
		return slot;
	};
	for (const block of blocks) {
		const slot = slotAt(block.startsAt, block.endsAt);
		if (block.status === "closed") Object.assign(slot, { state: "closed", closureReason: block.closureReason });
	}
	for (const appointment of appointments) {
		const slot = slotAt(appointment.startsAt);
		// La cita vigente va primero (feature 005: FR-012a).
		if (OCCUPYING.includes(appointment.status)) {
			slot.appointments.unshift(appointment);
			slot.state = "booked";
		} else {
			slot.appointments.push(appointment);
		}
	}
	return [...slots.values()].sort((a, b) => a.startsAt - b.startsAt);
}

export async function getDay(db: Db, doctorId: string, date: string, now: number): Promise<AgendaDay> {
	return { date, slots: await slotsBetween(db, doctorId, limaToUtc(date), limaToUtc(addLimaDays(date, 1)), now) };
}

/** Lunes a sábado de la semana que contiene `date`. */
export async function getWeek(db: Db, doctorId: string, date: string, now: number): Promise<AgendaWeek> {
	const weekStart = limaWeekStart(limaToUtc(date, 12 * 60));
	const slots = await slotsBetween(db, doctorId, limaToUtc(weekStart), limaToUtc(addLimaDays(weekStart, 6)), now);
	return {
		weekStart,
		days: Array.from({ length: 6 }, (_, index) => {
			const day = addLimaDays(weekStart, index);
			return { date: day, slots: slots.filter((slot) => limaDateOf(slot.startsAt) === day) };
		}),
	};
}

export async function listWaiting(db: Db, doctorId: string, now: number): Promise<{ items: DoctorAppointment[] }> {
	return {
		items: await doctorAppointments(
			db,
			doctorId,
			sql`c.status = 'scheduled' AND c.arrived_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM consulta k WHERE k.cita_id = c.id)`,
			now,
		),
	};
}
