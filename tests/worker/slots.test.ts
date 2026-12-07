import { describe, expect, it } from "vitest";
import { limaToUtc } from "@shared/datetime";
import { generateSlots, maskToWeekdays, publicationEnd, shiftOfMinute, weekdaysToMask, type SlotTemplate } from "@shared/slots";

// Lunes 07/12/2026, 07:00 en Lima.
const NOW = limaToUtc("2026-12-07", 420);

const template = (over: Partial<SlotTemplate> = {}): SlotTemplate => ({
	id: "h1",
	doctorId: "m1",
	roomId: "c1",
	weekdays: weekdaysToMask([1, 3]),
	startMinute: 480,
	endMinute: 720,
	validFromAt: limaToUtc("2026-12-07", 0),
	validToAt: limaToUtc("2027-03-01", 0),
	generatedUntilAt: null,
	...over,
});

const onDay = <T extends { startsAt: number }>(slots: T[], date: string): T[] =>
	slots.filter((slot) => slot.startsAt >= limaToUtc(date, 0) && slot.startsAt < limaToUtc(date, 1440));

describe("generación de bloques (RN01, FR-003)", () => {
	it("lunes y miércoles de 08:00 a 12:00 da 8 bloques de 30 minutos por día durante 4 semanas", () => {
		const slots = generateSlots({ templates: [template()], closures: [], now: NOW });
		expect(slots).toHaveLength(8 * 8);
		expect(onDay(slots, "2026-12-09")).toHaveLength(8);
		expect(onDay(slots, "2026-12-08")).toHaveLength(0);
		expect(slots.every((slot) => slot.endsAt - slot.startsAt === 30 * 60_000)).toBe(true);
		expect(slots.every((slot) => slot.status === "open" && slot.closureId === null)).toBe(true);
	});

	it("la ventana va de hoy a hoy + 27 días, recortada por la vigencia", () => {
		expect(publicationEnd(NOW)).toBe(limaToUtc("2027-01-04", 0));
		const slots = generateSlots({ templates: [template({ weekdays: 63 })], closures: [], now: NOW });
		expect(Math.max(...slots.map((slot) => slot.startsAt))).toBeLessThan(publicationEnd(NOW));
		const clipped = generateSlots({
			templates: [template({ validFromAt: limaToUtc("2026-12-14", 0), validToAt: limaToUtc("2026-12-17", 0) })],
			closures: [],
			now: NOW,
		});
		expect(clipped).toHaveLength(16);
	});

	it("no genera bloques ya iniciados", () => {
		const slots = generateSlots({ templates: [template()], closures: [], now: limaToUtc("2026-12-07", 540) });
		expect(onDay(slots, "2026-12-07").map((slot) => slot.startsAt)).toEqual(
			[570, 600, 630, 660, 690].map((minute) => limaToUtc("2026-12-07", minute)),
		);
	});

	it("continúa desde generatedUntilAt", () => {
		const slots = generateSlots({
			templates: [template({ generatedUntilAt: limaToUtc("2027-01-04", 0) })],
			closures: [],
			now: NOW,
		});
		expect(slots).toHaveLength(0);
		const next = generateSlots({
			templates: [template({ generatedUntilAt: limaToUtc("2027-01-04", 0) })],
			closures: [],
			now: limaToUtc("2026-12-08", 10),
		});
		expect(next).toHaveLength(8);
		expect(onDay(next, "2027-01-04")).toHaveLength(8);
	});

	it("marca closed los bloques de un cierre del médico o de un feriado para todos", () => {
		const slots = generateSlots({
			templates: [template()],
			closures: [
				{ id: "feriado", doctorId: null, startsAt: limaToUtc("2026-12-09", 0), endsAt: limaToUtc("2026-12-09", 1440) },
				{ id: "ausencia", doctorId: "m1", startsAt: limaToUtc("2026-12-14", 480), endsAt: limaToUtc("2026-12-14", 540) },
				{ id: "otro", doctorId: "m2", startsAt: limaToUtc("2026-12-16", 0), endsAt: limaToUtc("2026-12-16", 1440) },
			],
			now: NOW,
		});
		expect(onDay(slots, "2026-12-09").every((slot) => slot.status === "closed" && slot.closureId === "feriado")).toBe(true);
		expect(onDay(slots, "2026-12-14").filter((slot) => slot.status === "closed")).toHaveLength(2);
		expect(onDay(slots, "2026-12-16").every((slot) => slot.status === "open")).toBe(true);
	});

	it("turno mañana hasta las 13:00 y tarde desde las 13:00; máscara de días reversible", () => {
		expect(shiftOfMinute(750)).toBe("morning");
		expect(shiftOfMinute(780)).toBe("afternoon");
		expect(weekdaysToMask([1, 3, 6])).toBe(37);
		expect(maskToWeekdays(37)).toEqual([1, 3, 6]);
	});
});
