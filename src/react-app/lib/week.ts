import { DAY_MS, limaWeekStart, utcToLimaParts } from "@shared/datetime";

/** Semana que se muestra al abrir un calendario de turnos: la actual; el domingo, la siguiente. */
export function firstBookableWeek(): string {
	const now = Date.now();
	return limaWeekStart(utcToLimaParts(now).weekday === 7 ? now + DAY_MS : now);
}
