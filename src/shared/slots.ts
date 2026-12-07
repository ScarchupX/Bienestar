/** Generación pura de bloques de 30 minutos a partir de las plantillas (RN01; research R1). */
import { addLimaDays, limaToUtc, utcToLimaParts } from "./datetime";

export const SLOT_MINUTES = 30;
export const SLOT_MS = SLOT_MINUTES * 60_000;
/** Días publicados contando hoy (FR-003). */
export const PUBLICATION_DAYS = 28;
/** El turno mañana termina como máximo a las 13:00 (FR-004). */
export const SHIFT_BOUNDARY_MINUTE = 780;

export type Shift = "morning" | "afternoon";

export const SHIFT_LABELS: Record<Shift, string> = { morning: "Turno mañana", afternoon: "Turno tarde" };

export const WEEKDAY_LABELS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;

export function shiftOfMinute(minute: number): Shift {
	return minute < SHIFT_BOUNDARY_MINUTE ? "morning" : "afternoon";
}

/** Días 1 (lunes) … 7 (domingo) ↔ máscara de bits 1, 2, 4 … 64. */
export function weekdaysToMask(weekdays: number[]): number {
	return weekdays.reduce((mask, day) => mask | (1 << (day - 1)), 0);
}

export function maskToWeekdays(mask: number): number[] {
	return [1, 2, 3, 4, 5, 6, 7].filter((day) => mask & (1 << (day - 1)));
}

export interface SlotTemplate {
	id: string;
	doctorId: string;
	roomId: string;
	weekdays: number;
	startMinute: number;
	endMinute: number;
	validFromAt: number;
	/** Límite exclusivo de la vigencia. */
	validToAt: number;
	/** Límite exclusivo ya generado; nulo = nunca generado. */
	generatedUntilAt: number | null;
}

export interface SlotClosure {
	id: string;
	/** Nulo = todos los médicos (feriado). */
	doctorId: string | null;
	startsAt: number;
	endsAt: number;
}

export interface Slot {
	scheduleId: string;
	doctorId: string;
	roomId: string;
	startsAt: number;
	endsAt: number;
	status: "open" | "closed";
	closureId: string | null;
}

/** Límite exclusivo de la ventana publicada: 00:00 de Lima de hoy + 28 días. */
export function publicationEnd(now: number): number {
	return limaToUtc(addLimaDays(utcToLimaParts(now).date, PUBLICATION_DAYS));
}

/** Bloques aún no iniciados de las plantillas dentro de la ventana publicada. */
export function generateSlots({
	templates,
	closures,
	now,
}: {
	templates: SlotTemplate[];
	closures: SlotClosure[];
	now: number;
}): Slot[] {
	const today = limaToUtc(utcToLimaParts(now).date);
	const windowEnd = publicationEnd(now);
	const slots: Slot[] = [];
	for (const template of templates) {
		const from = Math.max(today, template.validFromAt, template.generatedUntilAt ?? 0);
		const to = Math.min(windowEnd, template.validToAt);
		if (from >= to) continue;
		for (let date = utcToLimaParts(from).date; limaToUtc(date) < to; date = addLimaDays(date, 1)) {
			const dayStart = limaToUtc(date);
			if (!(template.weekdays & (1 << (utcToLimaParts(dayStart).weekday - 1)))) continue;
			for (let minute = template.startMinute; minute < template.endMinute; minute += SLOT_MINUTES) {
				const startsAt = limaToUtc(date, minute);
				if (startsAt <= now) continue;
				const closure = closures.find(
					(item) =>
						(item.doctorId === null || item.doctorId === template.doctorId) && startsAt >= item.startsAt && startsAt < item.endsAt,
				);
				slots.push({
					scheduleId: template.id,
					doctorId: template.doctorId,
					roomId: template.roomId,
					startsAt,
					endsAt: startsAt + SLOT_MS,
					status: closure ? "closed" : "open",
					closureId: closure?.id ?? null,
				});
			}
		}
	}
	return slots;
}
