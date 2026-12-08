/** Programaciones de atención y agenda (CU-15; FR-001 a FR-006). */
import type { BlockState, Specialty } from "@shared/appointments";
import { addLimaDays, addLimaMonths, formatDate, limaToUtc, minuteToTime, timeToMinute, utcToLimaParts } from "@shared/datetime";
import type { AgendaBlock, Room, Schedule, ScheduleCatalogs } from "@shared/schedules";
import type { ScheduleDeactivateInput, ScheduleInput, ScheduleUpdateInput } from "@shared/schemas/schedules";
import { generateSlots, maskToWeekdays, publicationEnd, WEEKDAY_LABELS, weekdaysToMask, type Shift } from "@shared/slots";
import { sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { runWithAffected } from "./affected";
import { buildEventStatement } from "./audit";
import { insertSlotsStatement, loadClosures } from "./blocks";
import { errorText, inList, runStatements, type Statement } from "./db-utils";

interface ScheduleRow {
	id: string;
	doctorId: string;
	roomId: string;
	weekdays: number;
	shift: Shift;
	startMinute: number;
	endMinute: number;
	validFromAt: number;
	validToAt: number;
	version: number;
	deactivatedAt: number | null;
}

const SCHEDULE_COLUMNS = sql`id, medico_id AS doctorId, consultorio_id AS roomId, weekdays, shift,
	start_minute AS startMinute, end_minute AS endMinute, valid_from_at AS validFromAt, valid_to_at AS validToAt,
	version, deactivated_at AS deactivatedAt`;

function toSchedule(row: ScheduleRow): Schedule {
	return {
		id: row.id,
		doctorId: row.doctorId,
		roomId: row.roomId,
		weekdays: maskToWeekdays(row.weekdays),
		shift: row.shift,
		startTime: minuteToTime(row.startMinute),
		endTime: minuteToTime(row.endMinute),
		validFrom: utcToLimaParts(row.validFromAt).date,
		// El límite guardado es exclusivo: 00:00 del día siguiente al último.
		validTo: addLimaDays(utcToLimaParts(row.validToAt).date, -1),
		version: row.version,
	};
}

interface DoctorRow {
	id: string;
	fullName: string;
	status: "active" | "suspended" | "inactive";
	specialtyId: string;
	specialtyName: string;
	description: string;
	scheduleInfo: string;
	bookable: number;
	weekdays: number;
	opensMinute: number;
	closesMinute: number;
	currentTemplates: number;
}

function selectDoctors(db: Db, now: number, where = sql`1 = 1`) {
	return db.all<DoctorRow>(sql`
		SELECT m.usuario_id AS id, u.first_names || ' ' || u.last_names AS fullName, u.status AS status,
			e.id AS specialtyId, e.name AS specialtyName, e.description AS description, e.schedule_info AS scheduleInfo,
			e.bookable AS bookable, e.weekdays AS weekdays, e.opens_minute AS opensMinute, e.closes_minute AS closesMinute,
			(SELECT COUNT(*) FROM horario_atencion h
				WHERE h.medico_id = m.usuario_id AND h.deactivated_at IS NULL AND h.valid_to_at > ${now}) AS currentTemplates
		FROM medico m
		JOIN usuario u ON u.id = m.usuario_id
		JOIN especialidad e ON e.id = m.especialidad_id
		WHERE ${where}
		ORDER BY u.search_text`);
}

function toSpecialty(row: DoctorRow): Specialty & { weekdays: number[]; opensAt: string; closesAt: string } {
	return {
		id: row.specialtyId,
		name: row.specialtyName,
		description: row.description,
		scheduleInfo: row.scheduleInfo,
		bookable: row.bookable === 1,
		weekdays: maskToWeekdays(row.weekdays),
		opensAt: minuteToTime(row.opensMinute),
		closesAt: minuteToTime(row.closesMinute),
	};
}

export async function getScheduleCatalogs(db: Db, now: number): Promise<ScheduleCatalogs> {
	const doctors = await selectDoctors(db, now);
	const rooms = await db.all<Room>(sql`SELECT id, name, location FROM consultorio ORDER BY name`);
	return {
		doctors: doctors
			// Los no activos solo figuran mientras tengan programaciones que dar de baja (FR-006).
			.filter((doctor) => (doctor.status === "active" && doctor.bookable === 1) || doctor.currentTemplates > 0)
			.map((doctor) => ({
				id: doctor.id,
				fullName: doctor.fullName,
				active: doctor.status === "active",
				specialty: toSpecialty(doctor),
			})),
		rooms,
	};
}

export async function listSchedules(db: Db, doctorId: string, now: number): Promise<Schedule[]> {
	const rows = await db.all<ScheduleRow>(sql`
		SELECT ${SCHEDULE_COLUMNS} FROM horario_atencion
		WHERE medico_id = ${doctorId} AND deactivated_at IS NULL AND valid_to_at > ${now}
		ORDER BY valid_from_at, start_minute`);
	return rows.map(toSchedule);
}

interface Values {
	doctorId: string;
	roomId: string;
	weekdays: number;
	shift: Shift;
	startMinute: number;
	endMinute: number;
	validFromAt: number;
	validToAt: number;
}

function toValues(input: ScheduleInput): Values {
	return {
		doctorId: input.doctorId,
		roomId: input.roomId,
		weekdays: weekdaysToMask(input.weekdays),
		shift: input.shift,
		startMinute: timeToMinute(input.startTime),
		endMinute: timeToMinute(input.endTime),
		validFromAt: limaToUtc(input.validFrom),
		validToAt: limaToUtc(addLimaDays(input.validTo, 1)),
	};
}

/** Reglas que dependen de datos del servidor: médico, especialidad, consultorio y vigencia (FR-002–FR-004). */
async function assertValid(db: Db, input: ScheduleInput, now: number, currentValidFrom?: string) {
	const [doctor] = await selectDoctors(db, now, sql`m.usuario_id = ${input.doctorId}`);
	const fields: Record<string, string> = {};
	if (!doctor || doctor.status !== "active") fields.doctorId = "Selecciona un médico activo.";
	else if (doctor.bookable !== 1) fields.doctorId = "La especialidad de este médico no admite citas.";
	else {
		if (weekdaysToMask(input.weekdays) & ~doctor.weekdays) fields.weekdays = "La especialidad no atiende alguno de esos días.";
		const range = `${minuteToTime(doctor.opensMinute)} a ${minuteToTime(doctor.closesMinute)}`;
		const message = `Fuera del horario de la especialidad (${range}).`;
		if (timeToMinute(input.startTime) < doctor.opensMinute) fields.startTime = message;
		if (timeToMinute(input.endTime) > doctor.closesMinute) fields.endTime = message;
	}
	const room = await db.all(sql`SELECT 1 FROM consultorio WHERE id = ${input.roomId}`);
	if (room.length === 0) fields.roomId = "Selecciona un consultorio de la lista.";
	const today = utcToLimaParts(now).date;
	if (input.validFrom < today && input.validFrom !== currentValidFrom) fields.validFrom = "La vigencia empieza hoy o después.";
	if (input.validTo < today) fields.validTo = "La vigencia no puede terminar antes de hoy.";
	else if (input.validTo >= addLimaMonths(input.validFrom, 6)) fields.validTo = "La vigencia no puede superar los 6 meses.";
	if (Object.keys(fields).length > 0) throw new AppError("VALIDATION_ERROR", { fields });
}

/** Error SCHEDULE_OVERLAP que identifica la programación en conflicto, o `null` si no hay cruce. */
async function findOverlap(db: Db, values: Values, exceptId = ""): Promise<AppError | null> {
	const [other] = await db.all<ScheduleRow & { doctorName: string; roomName: string }>(sql`
		SELECT h.id AS id, h.medico_id AS doctorId, h.consultorio_id AS roomId, h.weekdays AS weekdays, h.shift AS shift,
			h.start_minute AS startMinute, h.end_minute AS endMinute, h.valid_from_at AS validFromAt, h.valid_to_at AS validToAt,
			h.version AS version, h.deactivated_at AS deactivatedAt,
			u.first_names || ' ' || u.last_names AS doctorName, r.name AS roomName
		FROM horario_atencion h
		JOIN usuario u ON u.id = h.medico_id
		JOIN consultorio r ON r.id = h.consultorio_id
		WHERE h.id <> ${exceptId} AND h.deactivated_at IS NULL
			AND (h.medico_id = ${values.doctorId} OR h.consultorio_id = ${values.roomId})
			AND (h.weekdays & ${values.weekdays}) <> 0
			AND h.start_minute < ${values.endMinute} AND ${values.startMinute} < h.end_minute
			AND h.valid_from_at < ${values.validToAt} AND ${values.validFromAt} < h.valid_to_at
		LIMIT 1`);
	if (!other) return null;
	const days = maskToWeekdays(other.weekdays)
		.map((day) => WEEKDAY_LABELS[day - 1]!.toLowerCase())
		.join(", ");
	const lastDay = other.validToAt - 1;
	return new AppError("SCHEDULE_OVERLAP", {
		message: `El horario se cruza con otra programación: ${days} de ${minuteToTime(other.startMinute)} a ${minuteToTime(other.endMinute)}, vigente del ${formatDate(other.validFromAt)} al ${formatDate(lastDay)} (${other.doctorName}, ${other.roomName}).`,
	});
}

async function slotsFor(db: Db, id: string, values: Values, now: number) {
	return generateSlots({
		templates: [{ id, ...values, generatedUntilAt: null }],
		closures: await loadClosures(db, now),
		now,
	});
}

export async function createSchedule(db: Db, { input, actorId, now }: { input: ScheduleInput; actorId: string; now: number }) {
	await assertValid(db, input, now);
	const values = toValues(input);
	const overlap = await findOverlap(db, values);
	if (overlap) throw overlap;

	const id = crypto.randomUUID();
	const slots = await slotsFor(db, id, values, now);
	try {
		await runStatements(db, [
			sql`
				INSERT INTO horario_atencion (id, medico_id, consultorio_id, weekdays, shift, start_minute, end_minute,
					valid_from_at, valid_to_at, generated_until_at, version, created_at, created_by, updated_at)
				VALUES (${id}, ${values.doctorId}, ${values.roomId}, ${values.weekdays}, ${values.shift}, ${values.startMinute},
					${values.endMinute}, ${values.validFromAt}, ${values.validToAt}, ${publicationEnd(now)}, 1, ${now}, ${actorId}, ${now})`,
			insertSlotsStatement(slots),
			buildEventStatement(db, "SCHEDULE_CREATED", { target: values.doctorId, actor: actorId, detail: { scheduleId: id }, at: now }),
		]);
	} catch (error) {
		// Otro administrador guardó una programación cruzada entre la comprobación y el batch.
		if (/SCHEDULE_CROSS/.test(errorText(error))) throw (await findOverlap(db, values)) ?? new AppError("SCHEDULE_OVERLAP");
		throw error;
	}
	return { schedule: toSchedule({ id, ...values, version: 1, deactivatedAt: null }), generatedBlocks: slots.length };
}

async function loadSchedule(db: Db, id: string, version: number): Promise<ScheduleRow> {
	const [row] = await db.all<ScheduleRow>(sql`SELECT ${SCHEDULE_COLUMNS} FROM horario_atencion WHERE id = ${id}`);
	if (!row) throw new AppError("NOT_FOUND");
	if (row.version !== version || row.deactivatedAt !== null) throw new AppError("SCHEDULE_CHANGED");
	return row;
}

/** La programación sigue igual que cuando el administrador la leyó. */
const sameVersion = (id: string, version: number) =>
	sql`EXISTS (SELECT 1 FROM horario_atencion WHERE id = ${id} AND version = ${version} AND deactivated_at IS NULL)`;

/** Un bloque con un paciente que ya llegó no se retira ni se mueve (feature 003, FR-007). */
async function futureBlocks(db: Db, scheduleId: string, now: number) {
	return db.all<{ id: string; startsAt: number }>(sql`
		SELECT id, starts_at AS startsAt FROM bloque_horario
		WHERE horario_id = ${scheduleId} AND retired_at IS NULL AND starts_at > ${now}
			AND NOT EXISTS (SELECT 1 FROM cita c WHERE c.bloque_id = bloque_horario.id AND c.status = 'scheduled' AND c.arrived_at IS NOT NULL)`);
}

function retireStatement(blockIds: string[], now: number): Statement {
	return sql`UPDATE bloque_horario SET retired_at = ${now} WHERE id IN ${inList(blockIds)}`;
}

export async function updateSchedule(
	db: Db,
	{ id, input, actorId, now }: { id: string; input: ScheduleUpdateInput; actorId: string; now: number },
): Promise<Schedule> {
	const current = await loadSchedule(db, id, input.version);
	if (input.doctorId !== current.doctorId) {
		throw new AppError("VALIDATION_ERROR", { fields: { doctorId: "No se puede cambiar el médico: da de baja y crea otra." } });
	}
	await assertValid(db, input, now, toSchedule(current).validFrom);
	const values = toValues(input);
	const overlap = await findOverlap(db, values, id);
	if (overlap) throw overlap;

	const slots = await slotsFor(db, id, values, now);
	const wanted = new Set(slots.map((slot) => slot.startsAt));
	const existing = await futureBlocks(db, id, now);
	const removed = existing.filter((block) => !wanted.has(block.startsAt)).map((block) => block.id);
	const kept = existing.filter((block) => wanted.has(block.startsAt)).map((block) => block.id);

	await runWithAffected(db, {
		condition: sql`c.bloque_id IN ${inList(removed)}`,
		confirmedAppointmentIds: input.confirmedAppointmentIds,
		reason: input.affectedReason,
		actorId,
		now,
		unchanged: sameVersion(id, input.version),
		onChanged: () => new AppError("SCHEDULE_CHANGED"),
		// Otro administrador guardó una programación cruzada entre la comprobación y el batch.
		onError: async (error) =>
			/SCHEDULE_CROSS/.test(errorText(error)) ? ((await findOverlap(db, values, id)) ?? new AppError("SCHEDULE_OVERLAP")) : undefined,
		statements: [
			sql`
				UPDATE horario_atencion SET consultorio_id = ${values.roomId}, weekdays = ${values.weekdays}, shift = ${values.shift},
					start_minute = ${values.startMinute}, end_minute = ${values.endMinute}, valid_from_at = ${values.validFromAt},
					valid_to_at = ${values.validToAt}, generated_until_at = ${publicationEnd(now)}, version = version + 1, updated_at = ${now}
				WHERE id = ${id}`,
			retireStatement(removed, now),
			sql`UPDATE bloque_horario SET consultorio_id = ${values.roomId} WHERE id IN ${inList(kept)}`,
			sql`
				UPDATE cita SET consultorio_id = ${values.roomId}
				WHERE bloque_id IN ${inList(kept)} AND status = 'scheduled' AND starts_at > ${now}`,
			insertSlotsStatement(slots),
			buildEventStatement(db, "SCHEDULE_UPDATED", { target: current.doctorId, actor: actorId, detail: { scheduleId: id }, at: now }),
		],
	});
	return toSchedule({ id, ...values, version: input.version + 1, deactivatedAt: null });
}

export async function deactivateSchedule(
	db: Db,
	{ id, input, actorId, now }: { id: string; input: ScheduleDeactivateInput; actorId: string; now: number },
): Promise<void> {
	const current = await loadSchedule(db, id, input.version);
	const removed = (await futureBlocks(db, id, now)).map((block) => block.id);
	await runWithAffected(db, {
		condition: sql`c.bloque_id IN ${inList(removed)}`,
		confirmedAppointmentIds: input.confirmedAppointmentIds,
		reason: input.affectedReason,
		actorId,
		now,
		unchanged: sameVersion(id, input.version),
		onChanged: () => new AppError("SCHEDULE_CHANGED"),
		statements: [
			sql`UPDATE horario_atencion SET deactivated_at = ${now}, version = version + 1, updated_at = ${now} WHERE id = ${id}`,
			retireStatement(removed, now),
			buildEventStatement(db, "SCHEDULE_DEACTIVATED", { target: current.doctorId, actor: actorId, detail: { scheduleId: id }, at: now }),
		],
	});
}

interface AgendaRow {
	id: string;
	startsAt: number;
	status: "open" | "closed";
	doctorStatus: string;
	closureReason: string | null;
	appointmentId: string | null;
	code: string | null;
	studentName: string | null;
	studentCode: string | null;
}

/** Semana de un médico con el estado de cada bloque y quién lo ocupa, sin motivo de consulta. */
export async function getAgenda(db: Db, doctorId: string, weekStart: string, now: number): Promise<AgendaBlock[]> {
	const doctor = await db.all(sql`SELECT 1 FROM medico WHERE usuario_id = ${doctorId}`);
	if (doctor.length === 0) throw new AppError("NOT_FOUND");
	const rows = await db.all<AgendaRow>(sql`
		SELECT b.id AS id, b.starts_at AS startsAt, b.status AS status, d.status AS doctorStatus, x.reason AS closureReason,
			c.id AS appointmentId, c.code AS code, s.first_names || ' ' || s.last_names AS studentName, e.student_code AS studentCode
		FROM bloque_horario b
		JOIN usuario d ON d.id = b.medico_id
		LEFT JOIN cierre_horario x ON x.id = b.cierre_id
		LEFT JOIN cita c ON c.bloque_id = b.id AND c.status IN ('scheduled','attended','no_show')
		LEFT JOIN usuario s ON s.id = c.estudiante_id
		LEFT JOIN estudiante e ON e.usuario_id = c.estudiante_id
		WHERE b.medico_id = ${doctorId} AND b.retired_at IS NULL
			AND b.starts_at >= ${limaToUtc(weekStart)} AND b.starts_at < ${limaToUtc(addLimaDays(weekStart, 7))}
		ORDER BY b.starts_at`);
	return rows.map((row) => {
		let state: BlockState = "available";
		if (row.appointmentId) state = "occupied";
		else if (row.status === "closed" || row.startsAt <= now || row.doctorStatus !== "active") state = "unavailable";
		return {
			id: row.id,
			startsAt: row.startsAt,
			state,
			closureReason: row.status === "closed" ? row.closureReason : null,
			appointment: row.appointmentId
				? {
						id: row.appointmentId,
						code: row.code!,
						studentName: row.studentName!,
						studentCode: row.studentCode!,
						startsAt: row.startsAt,
					}
				: null,
		};
	});
}
