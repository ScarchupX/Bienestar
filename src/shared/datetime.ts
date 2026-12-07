/**
 * Fechas: se guardan en milisegundos UTC y se muestran en America/Lima con es-PE
 * (constitución V, research R14). Única utilidad de formato del sistema.
 */

export const TIME_ZONE = "America/Lima";

const dateFormat = new Intl.DateTimeFormat("es-PE", {
	timeZone: TIME_ZONE,
	day: "2-digit",
	month: "2-digit",
	year: "numeric",
});

const timeFormat = new Intl.DateTimeFormat("es-PE", {
	timeZone: TIME_ZONE,
	hour: "2-digit",
	minute: "2-digit",
	hourCycle: "h23",
});

/** "14/03/2026" */
export function formatDate(ms: number): string {
	return dateFormat.format(ms);
}

/** "19:00" */
export function formatTime(ms: number): string {
	return timeFormat.format(ms);
}

/** "14/03/2026 19:00" */
export function formatDateTime(ms: number): string {
	return `${formatDate(ms)} ${formatTime(ms)}`;
}

/** Instante actual en milisegundos UTC. */
export function now(): number {
	return Date.now();
}

// ---------------------------------------------------------------------------------------------
// Calendario de Lima (feature 002; research R8). Las fechas civiles son "YYYY-MM-DD" y la hora del
// día es el minuto 0–1440. Toda conversión entre instantes UTC y hora de Lima pasa por aquí.
// ---------------------------------------------------------------------------------------------

const MINUTE_MS = 60_000;
export const DAY_MS = 86_400_000;

const partsFormat = new Intl.DateTimeFormat("en-US", {
	timeZone: TIME_ZONE,
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	minute: "2-digit",
	second: "2-digit",
	hourCycle: "h23",
});

function wallClockAsUtc(ms: number): number {
	const parts: Record<string, number> = {};
	for (const part of partsFormat.formatToParts(ms)) {
		if (part.type !== "literal") parts[part.type] = Number(part.value);
	}
	return Date.UTC(parts.year!, parts.month! - 1, parts.day!, parts.hour!, parts.minute!, parts.second!);
}

/** Diferencia entre la hora de Lima y UTC en ese instante. */
function offsetAt(ms: number): number {
	return wallClockAsUtc(ms) - Math.floor(ms / 1000) * 1000;
}

/** Instante UTC del minuto `minute` del día civil `date` en Lima. */
export function limaToUtc(date: string, minute = 0): number {
	const [year, month, day] = date.split("-").map(Number);
	const wall = Date.UTC(year!, month! - 1, day!) + minute * MINUTE_MS;
	return wall - offsetAt(wall - offsetAt(wall));
}

export interface LimaParts {
	date: string;
	minute: number;
	/** 1 = lunes … 7 = domingo. */
	weekday: number;
	year: number;
	month: number;
	day: number;
}

export function utcToLimaParts(ms: number): LimaParts {
	const wall = new Date(wallClockAsUtc(ms));
	return {
		date: wall.toISOString().slice(0, 10),
		minute: wall.getUTCHours() * 60 + wall.getUTCMinutes(),
		weekday: wall.getUTCDay() || 7,
		year: wall.getUTCFullYear(),
		month: wall.getUTCMonth() + 1,
		day: wall.getUTCDate(),
	};
}

/** Suma días a una fecha civil. */
export function addLimaDays(date: string, days: number): string {
	const [year, month, day] = date.split("-").map(Number);
	return new Date(Date.UTC(year!, month! - 1, day! + days)).toISOString().slice(0, 10);
}

/** Suma meses a una fecha civil (sin desbordar al mes siguiente). */
export function addLimaMonths(date: string, months: number): string {
	const [year, month, day] = date.split("-").map(Number);
	const last = new Date(Date.UTC(year!, month! - 1 + months + 1, 0)).getUTCDate();
	return new Date(Date.UTC(year!, month! - 1 + months, Math.min(day!, last))).toISOString().slice(0, 10);
}

/** Lunes (fecha civil) de la semana de Lima que contiene el instante. */
export function limaWeekStart(ms: number): string {
	const { date, weekday } = utcToLimaParts(ms);
	return addLimaDays(date, 1 - weekday);
}

/** Instantes [from, to) del mes "YYYY-MM". */
export function monthRange(month: string): { from: number; to: number } {
	const first = `${month}-01`;
	return { from: limaToUtc(first), to: limaToUtc(addLimaMonths(first, 1)) };
}

/** Ciclo académico que contiene el instante: I = enero–julio, II = agosto–diciembre. */
export function academicCycleRange(ms: number): { label: string; from: number; to: number } {
	const { year, month } = utcToLimaParts(ms);
	return month <= 7
		? { label: `${year}-I`, from: limaToUtc(`${year}-01-01`), to: limaToUtc(`${year}-08-01`) }
		: { label: `${year}-II`, from: limaToUtc(`${year}-08-01`), to: limaToUtc(`${year + 1}-01-01`) };
}

/** RN02: faltan menos de 24 horas (24 h exactas no es tardío). */
export function isLateChange(startsAt: number, at: number): boolean {
	return startsAt - at < DAY_MS;
}

/** "07:30" ↔ 450 */
export function minuteToTime(minute: number): string {
	return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

export function timeToMinute(time: string): number {
	const [hours, minutes] = time.split(":").map(Number);
	return hours! * 60 + minutes!;
}

const longDateFormat = new Intl.DateTimeFormat("es-PE", {
	timeZone: TIME_ZONE,
	weekday: "long",
	day: "numeric",
	month: "long",
	year: "numeric",
});

/** "miércoles, 9 de diciembre de 2026" */
export function formatLongDate(ms: number): string {
	return longDateFormat.format(ms);
}
