/** Plazos y cálculos clínicos (FR-036, RN06). */
import { bmi, deadlineAfter, isLateRecord, isSameLimaDay, noShowAllowedAt, restEndsAt } from "@shared/clinical";
import { limaToUtc } from "@shared/datetime";
import { describe, expect, it } from "vitest";

describe("plazos clínicos", () => {
	const startsAt = limaToUtc("2026-03-10", 9 * 60);

	it("el plazo de 3 días termina a las 00:00 de Lima del cuarto día", () => {
		const end = deadlineAfter(startsAt);
		expect(end).toBe(limaToUtc("2026-03-14"));
		expect(limaToUtc("2026-03-13", 1439)).toBeLessThan(end);
	});

	it("usa la fecha de Lima también entre 00:00 y 05:00 UTC", () => {
		// 02:00 UTC del 11 de marzo todavía es 10 de marzo en Lima.
		const night = Date.UTC(2026, 2, 11, 2);
		expect(deadlineAfter(night)).toBe(limaToUtc("2026-03-14"));
		expect(isSameLimaDay(night, startsAt)).toBe(true);
		expect(isLateRecord(startsAt, night)).toBe(false);
		expect(isLateRecord(startsAt, limaToUtc("2026-03-11"))).toBe(true);
	});

	it("la inasistencia se permite desde los 10 minutos exactos", () => {
		expect(noShowAllowedAt(startsAt)).toBe(startsAt + 600_000);
	});

	it("calcula el IMC con un decimal y 24 h de descanso", () => {
		expect(bmi(70, 175)).toBe(22.9);
		expect(bmi(null, 175)).toBeNull();
		expect(restEndsAt(startsAt) - startsAt).toBe(86_400_000);
	});
});
