/** Citas del estudiante (CU-05 a CU-08). Toda consulta se limita a las citas de quien la pide. */
import {
	CANCELLATION_LIMIT,
	type Appointment,
	AppointmentHistoryEntry,
	AppointmentList,
	AppointmentStatus,
	AppointmentTab,
	ConflictAppointment,
	PenaltyInfo,
	StudentDashboard,
} from "@shared/appointments";
import { academicCycleRange, DAY_MS, isLateChange, utcToLimaParts } from "@shared/datetime";
import { penaltyMessage } from "@shared/errors";
import { initialsOf } from "@shared/roles";
import { APPOINTMENT_MESSAGES, type BookInput, type CancelInput, type ListAppointmentsQuery, type RescheduleInput } from "@shared/schemas/appointments";
import { normalizeSearchTerm } from "@shared/search";
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { errorText, runStatements } from "./db-utils";
import { activePenaltyWhere, getActivePenalty } from "./penalties";

interface AppointmentRow {
	id: string;
	code: string;
	status: AppointmentStatus;
	specialtyId: string;
	specialtyName: string;
	doctorId: string;
	firstNames: string;
	lastNames: string;
	cmp: string;
	room: string;
	startsAt: number;
	endsAt: number;
	reason: string | null;
	rescheduled: number;
	dbuReason: string | null;
	cancelledAt: number | null;
	cancelReason: string | null;
	cancelLate: number | null;
	version: number;
	arrivedAt: number | null;
	absenceResolved: number;
}

/** Datos comunes con los que se calculan las acciones de todas las citas de un estudiante. */
export interface StudentContext {
	now: number;
	penalty: PenaltyInfo | null;
	cancellationsThisCycle: number;
}

export async function loadStudentContext(db: Db, studentId: string, now: number): Promise<StudentContext> {
	const cycle = academicCycleRange(now);
	const [row] = await db.all<{ total: number }>(sql`
		SELECT COUNT(*) AS total FROM cita
		WHERE estudiante_id = ${studentId} AND cancel_counts = 1 AND cancelled_at >= ${cycle.from} AND cancelled_at < ${cycle.to}`);
	return { now, penalty: await getActivePenalty(db, studentId, now), cancellationsThisCycle: row?.total ?? 0 };
}

function toAppointment(row: AppointmentRow, context: StudentContext): Appointment {
	const future = row.startsAt > context.now;
	const scheduled = row.status === "scheduled";
	// Con la llegada registrada ya no se cancela ni reprograma (feature 003, FR-007).
	const canCancel = (scheduled && future && row.arrivedAt === null) || row.status === "reschedule_required";
	return {
		id: row.id,
		code: row.code,
		status: row.status,
		specialty: { id: row.specialtyId, name: row.specialtyName },
		doctor: {
			id: row.doctorId,
			fullName: `${row.firstNames} ${row.lastNames}`,
			initials: initialsOf(row.firstNames, row.lastNames),
			licenseNumber: row.cmp,
		},
		room: row.room,
		startsAt: row.startsAt,
		endsAt: row.endsAt,
		reason: row.reason,
		rescheduled: row.rescheduled === 1,
		pendingRecord: scheduled && !future,
		justified: row.status === "no_show" && row.absenceResolved === 1,
		dbuReason: row.dbuReason,
		cancellation:
			row.cancelledAt === null ? null : { at: row.cancelledAt, reason: row.cancelReason ?? "", late: row.cancelLate === 1 },
		version: row.version,
		actions: {
			canCancel,
			canReschedule: canCancel && !context.penalty,
			canPrintTicket: scheduled && future,
			wouldBeLate: scheduled && future && isLateChange(row.startsAt, context.now),
			cancellationsThisCycle: context.cancellationsThisCycle,
			blockedByPenalty: context.penalty,
		},
	};
}

export async function findAppointments(db: Db, studentId: string, context: StudentContext, condition: SQL = sql`1 = 1`): Promise<Appointment[]> {
	const rows = await db.all<AppointmentRow>(sql`
		SELECT c.id AS id, c.code AS code, c.status AS status, c.especialidad_id AS specialtyId, e.name AS specialtyName,
			c.medico_id AS doctorId, u.first_names AS firstNames, u.last_names AS lastNames, m.cmp AS cmp, r.name AS room,
			c.starts_at AS startsAt, c.ends_at AS endsAt, c.reason AS reason, c.rescheduled AS rescheduled,
			c.dbu_reason AS dbuReason, c.cancelled_at AS cancelledAt, c.cancel_reason AS cancelReason,
			c.cancel_late AS cancelLate, c.version AS version, c.arrived_at AS arrivedAt,
			EXISTS (SELECT 1 FROM inasistencia i WHERE i.cita_id = c.id AND i.state IN ('justified','forgiven')) AS absenceResolved
		FROM cita c
		JOIN especialidad e ON e.id = c.especialidad_id
		JOIN medico m ON m.usuario_id = c.medico_id
		JOIN usuario u ON u.id = c.medico_id
		JOIN consultorio r ON r.id = c.consultorio_id
		WHERE c.estudiante_id = ${studentId} AND ${condition}
		ORDER BY c.starts_at DESC`);
	return rows.map((row) => toAppointment(row, context));
}

/** Detalle con historial. Una cita ajena o inexistente responde 404. */
export async function getMyAppointment(db: Db, studentId: string, appointmentId: string, now: number): Promise<Appointment> {
	const context = await loadStudentContext(db, studentId, now);
	const [appointment] = await findAppointments(db, studentId, context, sql`c.id = ${appointmentId}`);
	if (!appointment) throw new AppError("NOT_FOUND");
	const history = await db.all<Omit<AppointmentHistoryEntry, "late"> & { late: number }>(sql`
		SELECT type, occurred_at AS occurredAt, from_starts_at AS fromStartsAt, to_starts_at AS toStartsAt, late
		FROM historial_cambio_cita WHERE cita_id = ${appointmentId} ORDER BY occurred_at, rowid`);
	return { ...appointment, history: history.map((entry) => ({ ...entry, late: entry.late === 1 })) };
}

/** Primera cita del estudiante que cumple la condición, para explicar un conflicto. */
async function conflictingAppointment(db: Db, studentId: string, condition: SQL): Promise<ConflictAppointment | undefined> {
	const [row] = await db.all<ConflictAppointment>(sql`
		SELECT c.id AS id, c.code AS code, e.name AS specialty, c.starts_at AS startsAt, c.status AS status
		FROM cita c JOIN especialidad e ON e.id = c.especialidad_id
		WHERE c.estudiante_id = ${studentId} AND ${condition}
		ORDER BY c.starts_at LIMIT 1`);
	return row;
}

/** Cita activa del estudiante que ocupa el bloque (reintento de la misma operación). */
export async function findOwnOnBlock(db: Db, studentId: string, blockId: string): Promise<string | undefined> {
	const [row] = await db.all<{ id: string }>(sql`
		SELECT id FROM cita WHERE estudiante_id = ${studentId} AND bloque_id = ${blockId} AND status IN ('scheduled','attended','no_show')`);
	return row?.id;
}

/**
 * Explica por qué la base rechazó (o no aplicó) la reserva o reprogramación sobre un bloque
 * (research R4). `appointmentId` es la cita que se está moviendo.
 */
export async function slotConflict(
	db: Db,
	{ studentId, blockId, appointmentId = "", error, now }: { studentId: string; blockId: string; appointmentId?: string; error?: unknown; now: number },
): Promise<unknown> {
	const text = error === undefined ? "" : errorText(error);
	const [block] = await db.all<{ startsAt: number; specialtyId: string }>(sql`
		SELECT b.starts_at AS startsAt, m.especialidad_id AS specialtyId
		FROM bloque_horario b JOIN medico m ON m.usuario_id = b.medico_id WHERE b.id = ${blockId}`);
	if (text.includes("RN07_SPECIALTY") && block) {
		return new AppError("SPECIALTY_LIMIT", {
			appointment: await conflictingAppointment(
				db,
				studentId,
				sql`c.id <> ${appointmentId} AND c.especialidad_id = ${block.specialtyId}
					AND (c.status = 'reschedule_required' OR (c.status = 'scheduled' AND c.starts_at > ${now}))`,
			),
		});
	}
	if (/UNIQUE constraint failed: cita\.bloque_id/.test(text)) return new AppError("SLOT_TAKEN");
	if (/UNIQUE constraint failed: cita\.estudiante_id/.test(text) && block) {
		return new AppError("APPOINTMENT_OVERLAP", {
			appointment: await conflictingAppointment(
				db,
				studentId,
				sql`c.id <> ${appointmentId} AND c.starts_at = ${block.startsAt} AND c.status IN ('scheduled','attended','no_show')`,
			),
		});
	}
	if (error !== undefined) return error;
	const penalty = await getActivePenalty(db, studentId, now);
	if (penalty) return new AppError("PENALTY_ACTIVE", { message: penaltyMessage(penalty.endsAt, penalty.reason) });
	return new AppError("SLOT_UNAVAILABLE");
}

/** Bloque que se puede reservar: abierto, vigente, futuro, de un médico activo y sin penalidad. */
export function bookableBlockWhere(studentId: string, blockId: string, now: number): SQL {
	return sql`b.id = ${blockId} AND b.status = 'open' AND b.retired_at IS NULL AND b.starts_at > ${now}
		AND u.status = 'active' AND e.bookable = 1 AND NOT EXISTS (${activePenaltyWhere(studentId, now)})`;
}

/** Reserva en un único batch (RN08). `created` es false si el estudiante ya tenía ese bloque. */
export async function bookAppointment(
	db: Db,
	{ studentId, input, now }: { studentId: string; input: BookInput; now: number },
): Promise<{ appointment: Appointment; created: boolean }> {
	const id = crypto.randomUUID();
	const { year } = utcToLimaParts(now);
	let failure: unknown;
	try {
		await runStatements(db, [
			sql`INSERT INTO contador_cita (year, last_number) VALUES (${year}, 1)
				ON CONFLICT (year) DO UPDATE SET last_number = last_number + 1`,
			sql`INSERT INTO cita (id, code, estudiante_id, medico_id, especialidad_id, bloque_id, consultorio_id,
					starts_at, ends_at, status, reason, rules_accepted_at, created_at, updated_at)
				SELECT ${id}, 'C-' || CAST(${year} AS INTEGER) || '-' || printf('%05d', (SELECT last_number FROM contador_cita WHERE year = ${year})),
					${studentId}, b.medico_id, m.especialidad_id, b.id, b.consultorio_id, b.starts_at, b.ends_at,
					'scheduled', ${input.reason}, ${now}, ${now}, ${now}
				FROM bloque_horario b
				JOIN medico m ON m.usuario_id = b.medico_id
				JOIN usuario u ON u.id = b.medico_id
				JOIN especialidad e ON e.id = m.especialidad_id
				WHERE ${bookableBlockWhere(studentId, input.blockId, now)}`,
			sql`INSERT INTO historial_cambio_cita (id, cita_id, type, occurred_at, actor_id, to_starts_at, to_medico_id)
				SELECT ${crypto.randomUUID()}, id, 'booked', ${now}, ${studentId}, starts_at, medico_id FROM cita WHERE id = ${id}`,
		]);
	} catch (error) {
		failure = error;
	}

	if (failure === undefined) {
		const [inserted] = await db.all<{ id: string }>(sql`SELECT id FROM cita WHERE id = ${id}`);
		if (inserted) return { appointment: await getMyAppointment(db, studentId, id, now), created: true };
	}
	// Primero el reintento: el trigger de especialidad salta antes que el índice del bloque.
	const existing = await findOwnOnBlock(db, studentId, input.blockId);
	if (existing) return { appointment: await getMyAppointment(db, studentId, existing, now), created: false };
	throw await slotConflict(db, { studentId, blockId: input.blockId, error: failure, now });
}

const PAGE_SIZE = 10;

const IN_TAB: Record<AppointmentTab, (status: AppointmentStatus) => boolean> = {
	all: () => true,
	scheduled: (status) => status === "scheduled" || status === "reschedule_required",
	attended: (status) => status === "attended",
	cancelled: (status) => status === "cancelled",
};

/** Reprogramación requerida, luego las próximas (la más cercana arriba) y luego las demás. */
function listOrder(now: number): (a: Appointment, b: Appointment) => number {
	const rank = (item: Appointment) =>
		item.status === "reschedule_required" ? 0 : item.status === "scheduled" && item.startsAt > now ? 1 : 2;
	return (a, b) => rank(a) - rank(b) || (rank(a) === 1 ? a.startsAt - b.startsAt : b.startsAt - a.startsAt);
}

/** Historial del estudiante. Se filtra y pagina aquí: son pocas filas por persona (research R11). */
export async function listMyAppointments(
	db: Db,
	{ studentId, query, now }: { studentId: string; query: ListAppointmentsQuery; now: number },
): Promise<AppointmentList> {
	const context = await loadStudentContext(db, studentId, now);
	const all = await findAppointments(db, studentId, context);
	const term = normalizeSearchTerm(query.q ?? "");
	const matches = all
		.filter((item) => IN_TAB[query.tab](item.status))
		.filter((item) => !term || normalizeSearchTerm(`${item.doctor.fullName} ${item.specialty.name}`).includes(term))
		.sort(listOrder(now));
	const upcoming = all.filter((item) => item.status === "scheduled" && item.startsAt > now).map((item) => item.startsAt);
	const { year } = utcToLimaParts(now);
	const count = (tab: AppointmentTab) => all.filter((item) => IN_TAB[tab](item.status)).length;

	return {
		items: matches.slice((query.page - 1) * PAGE_SIZE, query.page * PAGE_SIZE),
		meta: { page: query.page, pageSize: PAGE_SIZE, total: matches.length, totalPages: Math.ceil(matches.length / PAGE_SIZE) },
		counts: { all: count("all"), scheduled: count("scheduled"), attended: count("attended"), cancelled: count("cancelled") },
		kpis: {
			total: all.length,
			upcoming: upcoming.length,
			nextStartsAt: upcoming.length ? Math.min(...upcoming) : null,
			attendedThisYear: all.filter((item) => item.status === "attended" && utcToLimaParts(item.startsAt).year === year).length,
			noShows: all.filter((item) => item.status === "no_show").length,
			hasActivePenalty: context.penalty !== null,
		},
	};
}

/** Solo se cambian las citas programadas que no empezaron y las que la DBU dejó por reprogramar. */
function modifiableWhere(studentId: string, appointmentId: string, version: number, now: number): SQL {
	return sql`cita.id = ${appointmentId} AND cita.estudiante_id = ${studentId} AND cita.version = ${version}
		AND (cita.status = 'reschedule_required' OR (cita.status = 'scheduled' AND cita.starts_at > ${now} AND cita.arrived_at IS NULL))`;
}

/** Comprueba propiedad, estado, versión y aceptación del cambio tardío antes de escribir. */
async function loadModifiable(
	db: Db,
	{ studentId, appointmentId, version, acknowledgeLate, now }: { studentId: string; appointmentId: string; version: number; acknowledgeLate: boolean; now: number },
): Promise<Appointment> {
	const current = await getMyAppointment(db, studentId, appointmentId, now);
	if (!current.actions.canCancel) throw new AppError("APPOINTMENT_NOT_MODIFIABLE");
	if (current.version !== version) throw new AppError("APPOINTMENT_CHANGED");
	if (current.actions.wouldBeLate && !acknowledgeLate) {
		throw new AppError("VALIDATION_ERROR", { fields: { acknowledgeLate: APPOINTMENT_MESSAGES.acknowledgeLate } });
	}
	return current;
}

/** Cancelación (CU-06): historial y cambio en un batch, condicionados por versión y estado. */
export async function cancelAppointment(
	db: Db,
	{ studentId, appointmentId, input, now }: { studentId: string; appointmentId: string; input: CancelInput; now: number },
): Promise<Appointment> {
	const request = { studentId, appointmentId, version: input.version, acknowledgeLate: input.acknowledgeLate, now };
	await loadModifiable(db, request);
	const condition = modifiableWhere(studentId, appointmentId, input.version, now);
	const late = sql`CASE WHEN cita.status = 'scheduled' AND cita.starts_at - ${now} < ${DAY_MS} THEN 1 ELSE 0 END`;
	const [, update] = await runStatements(db, [
		sql`INSERT INTO historial_cambio_cita (id, cita_id, type, occurred_at, actor_id, from_starts_at, from_medico_id, late, detail)
			SELECT ${crypto.randomUUID()}, id, 'cancelled', ${now}, ${studentId}, starts_at, medico_id, ${late}, ${input.reason}
			FROM cita WHERE ${condition}`,
		sql`UPDATE cita SET status = 'cancelled', cancelled_at = ${now}, cancelled_by = ${studentId}, cancel_reason = ${input.reason},
				cancel_late = ${late}, cancel_counts = (cita.status = 'scheduled'), version = version + 1, updated_at = ${now}
			WHERE ${condition}`,
	]);
	// Otra operación se adelantó entre la comprobación y el batch.
	if (!update?.meta.changes) {
		await loadModifiable(db, request);
		throw new AppError("APPOINTMENT_CHANGED");
	}
	return getMyAppointment(db, studentId, appointmentId, now);
}

/**
 * Reprogramación (CU-07), todo o nada: se toma el bloque nuevo y se libera el anterior en la misma
 * sentencia. La cita conserva su código (FR-029, FR-030).
 */
export async function rescheduleAppointment(
	db: Db,
	{ studentId, appointmentId, input, now }: { studentId: string; appointmentId: string; input: RescheduleInput; now: number },
): Promise<Appointment> {
	// Reintento: la cita ya está en ese bloque por esta misma operación.
	if ((await findOwnOnBlock(db, studentId, input.blockId)) === appointmentId) {
		const moved = await getMyAppointment(db, studentId, appointmentId, now);
		if (moved.rescheduled && moved.version === input.version + 1) return moved;
	}
	const request = { studentId, appointmentId, version: input.version, acknowledgeLate: input.acknowledgeLate, now };
	const current = await loadModifiable(db, request);
	const penalty = current.actions.blockedByPenalty;
	if (penalty) throw new AppError("PENALTY_ACTIVE", { message: penaltyMessage(penalty.endsAt, penalty.reason) });

	const source = sql`bloque_horario b, medico m, usuario u, especialidad e`;
	const condition = sql`${modifiableWhere(studentId, appointmentId, input.version, now)}
		AND m.usuario_id = b.medico_id AND u.id = b.medico_id AND e.id = m.especialidad_id
		AND m.especialidad_id = cita.especialidad_id
		AND (cita.status = 'reschedule_required' OR b.id <> cita.bloque_id)
		AND ${bookableBlockWhere(studentId, input.blockId, now)}`;
	let failure: unknown;
	let changes = 0;
	try {
		const [, update] = await runStatements(db, [
			sql`INSERT INTO historial_cambio_cita
					(id, cita_id, type, occurred_at, actor_id, from_starts_at, to_starts_at, from_medico_id, to_medico_id, late)
				SELECT ${crypto.randomUUID()}, cita.id, 'rescheduled', ${now}, ${studentId}, cita.starts_at, b.starts_at,
					cita.medico_id, b.medico_id,
					CASE WHEN cita.status = 'scheduled' AND cita.starts_at - ${now} < ${DAY_MS} THEN 1 ELSE 0 END
				FROM cita, ${source} WHERE ${condition}`,
			sql`UPDATE cita SET bloque_id = b.id, medico_id = b.medico_id, consultorio_id = b.consultorio_id,
					starts_at = b.starts_at, ends_at = b.ends_at, status = 'scheduled', rescheduled = 1, dbu_reason = NULL,
					version = cita.version + 1, updated_at = ${now}
				FROM ${source} WHERE ${condition}`,
		]);
		changes = update?.meta.changes ?? 0;
	} catch (error) {
		failure = error;
	}
	if (failure !== undefined || !changes) {
		if (failure === undefined) await loadModifiable(db, request);
		throw await slotConflict(db, { studentId, blockId: input.blockId, appointmentId, error: failure, now });
	}
	return getMyAppointment(db, studentId, appointmentId, now);
}

/** Resumen del inicio del estudiante (FR-035): indicadores del ciclo académico y cita vigente. */
export async function getDashboard(db: Db, studentId: string, now: number): Promise<StudentDashboard> {
	const context = await loadStudentContext(db, studentId, now);
	const cycle = academicCycleRange(now);
	const all = await findAppointments(db, studentId, context);
	const inCycle = (status: AppointmentStatus) =>
		all.filter((item) => item.status === status && item.startsAt >= cycle.from && item.startsAt < cycle.to).length;
	const upcoming = all.filter((item) => item.status === "scheduled" && item.startsAt > now).sort((a, b) => a.startsAt - b.startsAt);
	return {
		cycle: cycle.label,
		kpis: {
			scheduled: inCycle("scheduled"),
			attended: inCycle("attended"),
			cancellations: context.cancellationsThisCycle,
			cancellationLimit: CANCELLATION_LIMIT,
			activePenalties: context.penalty ? 1 : 0,
		},
		nextAppointment: upcoming[0] ?? null,
		needsReschedule: all.filter((item) => item.status === "reschedule_required").sort((a, b) => a.startsAt - b.startsAt),
		penalty: context.penalty,
	};
}
