import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatTime, now } from "@shared/datetime";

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
