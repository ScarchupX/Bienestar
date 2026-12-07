/** Consulta de especialidades y disponibilidad (CU-04). Nunca expone quién ocupa un bloque. */
import type { Availability, AvailabilityBlock, AvailabilityDay, DoctorCardData, SpecialtyWithDoctors } from "@shared/appointments";
import { addLimaDays, isLateChange, limaToUtc, limaWeekStart, monthRange, utcToLimaParts } from "@shared/datetime";
import { initialsOf } from "@shared/roles";
import { shiftOfMinute, type Shift } from "@shared/slots";
import { sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";

export async function listSpecialties(db: Db, now: number): Promise<SpecialtyWithDoctors[]> {
	const specialties = await db.all<{ id: string; name: string; description: string; scheduleInfo: string; bookable: number }>(sql`
		SELECT id, name, description, schedule_info AS scheduleInfo, bookable FROM especialidad ORDER BY bookable DESC, name`);
	const rows = await db.all<{
		id: string;
		specialtyId: string;
		firstNames: string;
		lastNames: string;
		cmp: string;
		shift: Shift | null;
		room: string | null;
	}>(sql`
		SELECT DISTINCT m.usuario_id AS id, m.especialidad_id AS specialtyId, u.first_names AS firstNames,
			u.last_names AS lastNames, m.cmp AS cmp, h.shift AS shift, r.name AS room
		FROM medico m
		JOIN usuario u ON u.id = m.usuario_id AND u.status = 'active'
		LEFT JOIN horario_atencion h ON h.medico_id = m.usuario_id AND h.deactivated_at IS NULL AND h.valid_to_at > ${now}
		LEFT JOIN consultorio r ON r.id = h.consultorio_id
		ORDER BY u.search_text, h.shift DESC, r.name`);

	const doctors = new Map<string, DoctorCardData & { specialtyId: string }>();
	for (const row of rows) {
		const doctor = doctors.get(row.id) ?? {
			id: row.id,
			specialtyId: row.specialtyId,
			fullName: `${row.firstNames} ${row.lastNames}`,
			initials: initialsOf(row.firstNames, row.lastNames),
			licenseNumber: row.cmp,
			shifts: [],
			rooms: [],
		};
		if (row.shift && !doctor.shifts.includes(row.shift)) doctor.shifts.push(row.shift);
		if (row.room && !doctor.rooms.includes(row.room)) doctor.rooms.push(row.room);
		doctors.set(row.id, doctor);
	}
	const all = [...doctors.values()];
	return specialties.map((specialty) => ({
		...specialty,
		bookable: specialty.bookable === 1,
		doctors:
			specialty.bookable === 1
				? all.filter((doctor) => doctor.specialtyId === specialty.id).map(({ specialtyId: _, ...card }) => card)
				: [],
	}));
}

interface BlockRow {
	id: string;
	startsAt: number;
	endsAt: number;
	status: "open" | "closed";
	room: string;
	occupied: number;
}

export async function getAvailability(
	db: Db,
	{ doctorId, weekStart, month, now }: { doctorId: string; weekStart: string; month?: string; now: number },
): Promise<Omit<Availability, "penalty">> {
	const [doctor] = await db.all<{ status: string }>(sql`
		SELECT u.status AS status FROM medico m JOIN usuario u ON u.id = m.usuario_id WHERE m.usuario_id = ${doctorId}`);
	if (!doctor) throw new AppError("NOT_FOUND");
	const monday = limaWeekStart(limaToUtc(weekStart, 720));
	const week = { from: limaToUtc(monday), to: limaToUtc(addLimaDays(monday, 6)) };
	const range = monthRange(month ?? monday.slice(0, 7));

	// El estado "ocupado" se deriva de las citas (research R5).
	const select = (from: number, to: number) =>
		db.all<BlockRow>(sql`
			SELECT b.id AS id, b.starts_at AS startsAt, b.ends_at AS endsAt, b.status AS status, r.name AS room,
				EXISTS (SELECT 1 FROM cita c WHERE c.bloque_id = b.id AND c.status IN ('scheduled','attended','no_show')) AS occupied
			FROM bloque_horario b
			JOIN consultorio r ON r.id = b.consultorio_id
			WHERE b.medico_id = ${doctorId} AND b.retired_at IS NULL AND b.starts_at >= ${from} AND b.starts_at < ${to}
			ORDER BY b.starts_at`);
	const toBlock = (row: BlockRow): AvailabilityBlock => {
		const offered = row.status === "open" && row.startsAt > now && doctor.status === "active";
		return {
			id: row.id,
			startsAt: row.startsAt,
			endsAt: row.endsAt,
			shift: shiftOfMinute(utcToLimaParts(row.startsAt).minute),
			state: row.occupied ? "occupied" : offered ? "available" : "unavailable",
			room: row.room,
			lateNotice: isLateChange(row.startsAt, now),
		};
	};

	const weekBlocks = (await select(week.from, week.to)).map(toBlock);
	const monthBlocks = (await select(range.from, range.to)).map(toBlock);

	const days: AvailabilityDay[] = [0, 1, 2, 3, 4, 5].map((offset) => {
		const date = addLimaDays(monday, offset);
		const blocks = weekBlocks.filter((block) => utcToLimaParts(block.startsAt).date === date);
		const freeCount = blocks.filter((block) => block.state === "available").length;
		const full = freeCount === 0 && blocks.some((block) => block.state === "occupied");
		return { date, state: freeCount > 0 ? "open" : full ? "full" : "none", freeCount, blocks };
	});

	return {
		month: {
			available: monthBlocks.filter((block) => block.state === "available").length,
			occupied: monthBlocks.filter((block) => block.state === "occupied").length,
		},
		days,
	};
}
