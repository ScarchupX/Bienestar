/**
 * Genera `seed/seed-schedule.sql` con fechas relativas al día de ejecución (research R12): agenda de
 * los médicos demo, bloques de las 4 semanas pasadas y las 4 publicadas, citas en todos los estados,
 * un cierre y un estudiante con penalidad. Datos ficticios; nunca aplicar en producción.
 */
import { writeFileSync } from "node:fs";
import { DAY_MS, addLimaDays, limaToUtc, utcToLimaParts } from "../src/shared/datetime";
import { generateSlots, publicationEnd, type Slot, type SlotTemplate } from "../src/shared/slots";

type Value = string | number | null;

function sql(value: Value): string {
	if (value === null) return "NULL";
	if (typeof value === "number") return String(value);
	return `'${value.replaceAll("'", "''")}'`;
}

function insert(table: string, row: Record<string, Value>): string {
	const columns = Object.keys(row);
	return `INSERT OR IGNORE INTO ${table} (${columns.join(", ")}) VALUES (${columns.map((c) => sql(row[c]!)).join(", ")});`;
}

const now = Date.now();
const today = utcToLimaParts(now).date;
const year = utcToLimaParts(now).year;
const ADMIN = "usr-admin-demo";
const validFromAt = limaToUtc(addLimaDays(today, -28));
const validToAt = limaToUtc(addLimaDays(today, 120));

const plan = [
	{ id: "hor-demo-medicina-m", doctor: "usr-medico-general", room: "con-medicina", weekdays: 31, start: 480, end: 720, specialty: "esp-medicina-general" },
	{ id: "hor-demo-medicina-t", doctor: "usr-medico-general", room: "con-medicina", weekdays: 31, start: 840, end: 1020, specialty: "esp-medicina-general" },
	{ id: "hor-demo-odontologia", doctor: "usr-medico-odontologia", room: "con-odontologia", weekdays: 31, start: 480, end: 720, specialty: "esp-odontologia" },
	{ id: "hor-demo-psicologia", doctor: "usr-medico-psicologia", room: "con-psicologia", weekdays: 63, start: 510, end: 720, specialty: "esp-psicologia" },
	{ id: "hor-demo-nutricion", doctor: "usr-medico-nutricion", room: "con-nutricion", weekdays: 21, start: 540, end: 750, specialty: "esp-nutricion" },
] as const;

const templates: SlotTemplate[] = plan.map((item) => ({
	id: item.id,
	doctorId: item.doctor,
	roomId: item.room,
	weekdays: item.weekdays,
	startMinute: item.start,
	endMinute: item.end,
	validFromAt,
	validToAt,
	generatedUntilAt: null,
}));

// Pasado (las 4 semanas anteriores) y futuro (la ventana publicada), sin repetir.
const byKey = new Map<string, Slot>();
for (const at of [validFromAt, now]) {
	for (const slot of generateSlots({ templates, closures: [], now: at })) byKey.set(`${slot.doctorId}-${slot.startsAt}`, slot);
}
const slots = [...byKey.values()].sort((a, b) => a.startsAt - b.startsAt);
const blockId = (slot: Slot) => `blk-${slot.doctorId.replace("usr-medico-", "")}-${slot.startsAt}`;

const used = new Set<string>();
// Sin horas repetidas: un estudiante no puede tener dos citas a la vez (la base rechaza la segunda).
const usedTimes = new Set<number>();

/** El `index`-ésimo bloque libre del médico, hacia el futuro (desde 2 días) o hacia el pasado. */
function pick(doctor: string, direction: "future" | "past", index = 0): Slot {
	const candidates = slots.filter(
		(slot) =>
			slot.doctorId === `usr-medico-${doctor}` &&
			!used.has(blockId(slot)) &&
			!usedTimes.has(slot.startsAt) &&
			(direction === "future" ? slot.startsAt > now + 2 * DAY_MS : slot.startsAt < now - DAY_MS),
	);
	if (direction === "past") candidates.reverse();
	const slot = candidates[index * 9];
	if (!slot) throw new Error(`Sin bloques ${direction} para ${doctor}`);
	used.add(blockId(slot));
	usedTimes.add(slot.startsAt);
	return slot;
}

// Cierre de un día futuro de Nutrición (feriado institucional ficticio).
const closureSlot = slots.filter((slot) => slot.doctorId === "usr-medico-nutricion" && slot.startsAt > now + 10 * DAY_MS)[0]!;
const closureDate = utcToLimaParts(closureSlot.startsAt).date;
const closure = {
	id: "cie-demo-1",
	doctorId: "usr-medico-nutricion",
	startsAt: limaToUtc(closureDate),
	endsAt: limaToUtc(closureDate, 1440),
	reason: "Capacitación institucional del personal",
};
for (const slot of slots) {
	if (slot.doctorId === closure.doctorId && slot.startsAt >= closure.startsAt && slot.startsAt < closure.endsAt) {
		slot.status = "closed";
		slot.closureId = closure.id;
		used.add(blockId(slot));
	}
}

const SPECIALTY_OF: Record<string, string> = Object.fromEntries(plan.map((item) => [item.doctor, item.specialty]));

interface DemoAppointment {
	student: number;
	slot: Slot;
	status: "scheduled" | "attended" | "cancelled" | "no_show" | "reschedule_required";
	reason?: string;
}

// El orden importa: primero las pasadas y al final las vigentes (trigger de RN07).
const appointments: DemoAppointment[] = [
	{ student: 1, slot: pick("odontologia", "past"), status: "attended", reason: "Control dental" },
	{ student: 1, slot: pick("general", "past"), status: "cancelled" },
	{ student: 1, slot: pick("psicologia", "past"), status: "no_show" },
	{ student: 2, slot: pick("general", "past", 1), status: "attended", reason: "Dolor de cabeza frecuente" },
	{ student: 10, slot: pick("general", "past", 2), status: "no_show" },
	{ student: 10, slot: pick("odontologia", "past", 1), status: "no_show" },
	{ student: 1, slot: pick("general", "future"), status: "scheduled", reason: "Chequeo general" },
	{ student: 1, slot: pick("odontologia", "future", 1), status: "scheduled" },
	{ student: 1, slot: pick("psicologia", "future", 2), status: "reschedule_required" },
	{ student: 2, slot: pick("general", "future", 1), status: "scheduled" },
	{ student: 3, slot: pick("psicologia", "future"), status: "scheduled", reason: "Orientación vocacional" },
	{ student: 4, slot: pick("nutricion", "future"), status: "scheduled" },
];

const lines: string[] = [
	"-- Generado por scripts/generate-schedule-seed.ts. NO EDITAR A MANO NI PUBLICAR EN PRODUCCIÓN.",
	...plan.map((item) =>
		insert("horario_atencion", {
			id: item.id,
			medico_id: item.doctor,
			consultorio_id: item.room,
			weekdays: item.weekdays,
			shift: item.start < 780 ? "morning" : "afternoon",
			start_minute: item.start,
			end_minute: item.end,
			valid_from_at: validFromAt,
			valid_to_at: validToAt,
			generated_until_at: publicationEnd(now),
			version: 1,
			created_at: now,
			created_by: ADMIN,
			updated_at: now,
		}),
	),
	insert("cierre_horario", {
		id: closure.id,
		medico_id: closure.doctorId,
		starts_at: closure.startsAt,
		ends_at: closure.endsAt,
		reason: closure.reason,
		created_at: now,
		created_by: ADMIN,
	}),
	...slots.map((slot) =>
		insert("bloque_horario", {
			id: blockId(slot),
			horario_id: slot.scheduleId,
			medico_id: slot.doctorId,
			consultorio_id: slot.roomId,
			starts_at: slot.startsAt,
			ends_at: slot.endsAt,
			status: slot.status,
			cierre_id: slot.closureId,
		}),
	),
];

appointments.forEach((appointment, index) => {
	const { slot, status } = appointment;
	const id = `cit-demo-${index + 1}`;
	const student = `usr-estudiante-${appointment.student}`;
	const createdAt = Math.min(now, slot.startsAt) - 3 * DAY_MS;
	const cancelled = status === "cancelled";
	lines.push(
		insert("cita", {
			id,
			code: `C-${year}-${String(index + 1).padStart(5, "0")}`,
			estudiante_id: student,
			medico_id: slot.doctorId,
			especialidad_id: SPECIALTY_OF[slot.doctorId]!,
			bloque_id: blockId(slot),
			consultorio_id: slot.roomId,
			starts_at: slot.startsAt,
			ends_at: slot.endsAt,
			status,
			reason: appointment.reason ?? null,
			rules_accepted_at: createdAt,
			dbu_reason: status === "reschedule_required" ? "El profesional estará en comisión de servicio." : null,
			cancelled_at: cancelled ? slot.startsAt - 2 * DAY_MS : null,
			cancelled_by: cancelled ? student : null,
			cancel_reason: cancelled ? "Cruce con un examen parcial" : null,
			cancel_late: cancelled ? 0 : null,
			cancel_counts: cancelled ? 1 : null,
			version: 1,
			created_at: createdAt,
			updated_at: now,
		}),
		insert("historial_cambio_cita", {
			id: `his-demo-${index + 1}`,
			cita_id: id,
			type: "booked",
			occurred_at: createdAt,
			actor_id: student,
			to_starts_at: slot.startsAt,
			to_medico_id: slot.doctorId,
			late: 0,
		}),
	);
});

lines.push(
	`INSERT INTO contador_cita (year, last_number) VALUES (${year}, ${appointments.length}) ON CONFLICT(year) DO UPDATE SET last_number = max(last_number, excluded.last_number);`,
	insert("penalidad", {
		id: "pen-demo-1",
		estudiante_id: "usr-estudiante-10",
		reason: "2 inasistencias injustificadas",
		status: "active",
		days: 30,
		starts_at: now - 2 * DAY_MS,
		ends_at: now + 28 * DAY_MS,
		created_at: now,
	}),
);

writeFileSync("seed/seed-schedule.sql", `${lines.join("\n")}\n`, "utf8");
console.log(`seed/seed-schedule.sql generado: ${plan.length} programaciones, ${slots.length} bloques, ${appointments.length} citas.`);
