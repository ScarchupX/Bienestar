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
