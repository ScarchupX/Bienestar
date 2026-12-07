import { describe, expect, it } from "vitest";
import {
	academicCycleRange,
	addLimaDays,
	formatDate,
	formatDateTime,
	formatTime,
	isLateChange,
	limaToUtc,
	limaWeekStart,
	monthRange,
	now,
	utcToLimaParts,
} from "@shared/datetime";
import source from "../../src/shared/datetime.ts?raw";

describe("datetime (America/Lima, es-PE)", () => {
	// 2026-03-15 00:00:00 UTC = 2026-03-14 19:00 en Lima (UTC-5).
	const midnightUtc = Date.UTC(2026, 2, 15, 0, 0, 0);

	it("muestra la medianoche UTC como el día anterior a las 19:00 en Lima", () => {
		expect(formatDate(midnightUtc)).toBe("14/03/2026");
		expect(formatTime(midnightUtc)).toBe("19:00");
		expect(formatDateTime(midnightUtc)).toBe("14/03/2026 19:00");
	});

	it("formatea un instante cualquiera en hora de Lima", () => {
		const instant = Date.UTC(2026, 11, 6, 15, 30, 0); // 10:30 en Lima
		expect(formatDate(instant)).toBe("06/12/2026");
		expect(formatTime(instant)).toBe("10:30");
	});

	it("now() devuelve milisegundos UTC", () => {
		const before = Date.now();
		const value = now();
		expect(value).toBeGreaterThanOrEqual(before);
		expect(Number.isInteger(value)).toBe(true);
	});
});

describe("calendario de Lima y anticipación de 24 h (feature 002, RN02)", () => {
	it("no usa la zona horaria del proceso: ningún método de hora local de Date", () => {
		expect(source).not.toMatch(/\.(get|set)(FullYear|Month|Date|Day|Hours|Minutes)\(/);
		expect(source).not.toMatch(/getTimezoneOffset/);
	});

	it("limaToUtc y utcToLimaParts son inversas", () => {
		const instant = limaToUtc("2026-12-10", 480);
		expect(instant).toBe(Date.UTC(2026, 11, 10, 13, 0));
		expect(utcToLimaParts(instant)).toMatchObject({ date: "2026-12-10", minute: 480, weekday: 4, year: 2026 });
		expect(limaToUtc("2026-12-10", 1440)).toBe(limaToUtc("2026-12-11", 0));
	});

	it("limaWeekStart devuelve el lunes, también un domingo y entre las 00:00 y 05:00 UTC", () => {
		expect(limaWeekStart(limaToUtc("2026-12-13", 600))).toBe("2026-12-07");
		// Lunes 14 a las 02:00 UTC todavía es domingo 13 en Lima.
		expect(limaWeekStart(Date.UTC(2026, 11, 14, 2, 0))).toBe("2026-12-07");
		expect(limaWeekStart(Date.UTC(2026, 11, 14, 5, 0))).toBe("2026-12-14");
	});

	it("addLimaDays y monthRange", () => {
		expect(addLimaDays("2026-12-31", 1)).toBe("2027-01-01");
		expect(addLimaDays("2026-03-01", -1)).toBe("2026-02-28");
		expect(monthRange("2026-12")).toEqual({ from: limaToUtc("2026-12-01", 0), to: limaToUtc("2027-01-01", 0) });
	});

	it("ciclo académico: I de enero a julio, II de agosto a diciembre", () => {
		expect(academicCycleRange(limaToUtc("2026-07-31", 1410))).toEqual({
			label: "2026-I",
			from: limaToUtc("2026-01-01", 0),
			to: limaToUtc("2026-08-01", 0),
		});
		expect(academicCycleRange(limaToUtc("2026-08-01", 0))).toEqual({
			label: "2026-II",
			from: limaToUtc("2026-08-01", 0),
			to: limaToUtc("2027-01-01", 0),
		});
	});

	it("isLateChange: 24 h exactas no es tardío; un milisegundo menos sí", () => {
		const now = limaToUtc("2026-12-09", 481);
		expect(isLateChange(now + 86_400_000, now)).toBe(false);
		expect(isLateChange(now + 86_399_999, now)).toBe(true);
		// Cita de mañana a las 08:00 vista hoy a las 08:01.
		expect(isLateChange(limaToUtc("2026-12-10", 480), now)).toBe(true);
	});
});
