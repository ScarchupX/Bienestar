/** CU-04 (RF08): especialidades, médicos y disponibilidad (FR-008 a FR-011, FR-013; RN01, RN08). */
import type { Availability, SpecialtyWithDoctors } from "@shared/appointments";
import { addLimaDays, limaToUtc, limaWeekStart, utcToLimaParts } from "@shared/datetime";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { getAvailability } from "../../src/worker/services/availability";
import { apiFetch, json } from "./helpers";
import { createDoctor, createStudent, insertAppointment, insertBlock, insertTemplate, type TestDoctor } from "./schedule-helpers";

const weekStart = limaWeekStart(Date.now() + 14 * 86_400_000);
const date = (offset: number) => addLimaDays(weekStart, offset);
let student: Awaited<ReturnType<typeof createStudent>>;
let occupant: Awaited<ReturnType<typeof createStudent>>;
let doctor: TestDoctor;

beforeAll(async () => {
	student = await createStudent();
	occupant = await createStudent();
	doctor = await createDoctor();
	// Lunes: libre, ocupado y cerrado. Martes: todo ocupado. Miércoles: retirado.
	await insertBlock(doctor, limaToUtc(date(0), 480));
	await insertAppointment(occupant.id, await insertBlock(doctor, limaToUtc(date(0), 510)), { reason: "PRIVADO-789" });
	await insertBlock(doctor, limaToUtc(date(0), 840), { status: "closed" });
	const other = await createStudent();
	await insertAppointment(other.id, await insertBlock(doctor, limaToUtc(date(1), 480)));
	await insertBlock(doctor, limaToUtc(date(2), 480), { retired: true });
});

const get = (query: string, cookie = student.cookie) => apiFetch(`/availability?${query}`, { cookie });

describe("disponibilidad semanal", () => {
	it("devuelve 6 días con cupos, Agotado o sin atención, y las tarjetas del mes", async () => {
		const response = await get(`doctorId=${doctor.id}&weekStart=${weekStart}&month=${date(0).slice(0, 7)}`);
		expect(response.status).toBe(200);
		const body = await json<Availability>(response);
		expect(body.days.map((day) => day.date)).toEqual([0, 1, 2, 3, 4, 5].map(date));
		expect(body.days.map((day) => [day.state, day.freeCount]).slice(0, 4)).toEqual([
			["open", 1],
			["full", 0],
			["none", 0],
			["none", 0],
		]);
		const sameMonth = [0, 1].filter((offset) => date(offset).slice(0, 7) === date(0).slice(0, 7));
		expect(body.month).toEqual({ available: 1, occupied: sameMonth.length });
	});

	it("marca cada bloque, el turno y el consultorio sin datos de quien lo ocupa", async () => {
		const response = await get(`doctorId=${doctor.id}&weekStart=${weekStart}`);
		const text = await response.text();
		for (const secret of [occupant.id, occupant.code!, occupant.lastNames, "PRIVADO-789"]) expect(text).not.toContain(secret);
		const [monday] = (JSON.parse(text) as Availability).days;
		expect(monday!.blocks.map((block) => [block.state, block.shift])).toEqual([
			["available", "morning"],
			["occupied", "morning"],
			["unavailable", "afternoon"],
		]);
		expect(monday!.blocks[0]!.room).toContain("con-");
		expect(monday!.blocks[0]!.lateNotice).toBe(false);
	});

	it("los iniciados no están disponibles y los de menos de 24 h llevan aviso", async () => {
		const now = limaToUtc(date(0), 495);
		const result = await getAvailability(getDb(env), { doctorId: doctor.id, weekStart, now });
		const [monday, tuesday] = result.days;
		expect(monday!.blocks[0]!.state).toBe("unavailable");
		expect(monday!.blocks[1]!.lateNotice).toBe(true);
		// Martes 08:00 está a 23 h 45 min.
		expect(tuesday!.blocks[0]!.lateNotice).toBe(true);
	});

	it("de un médico no activo todo está no disponible; médico inexistente 404; parámetros inválidos 400", async () => {
		const suspended = await createDoctor({ status: "suspended" });
		await insertBlock(suspended, limaToUtc(date(0), 600));
		const body = await json<Availability>(await get(`doctorId=${suspended.id}&weekStart=${weekStart}`));
		expect(body.days[0]!.blocks.map((block) => block.state)).toEqual(["unavailable"]);
		expect((await get(`doctorId=no-existe&weekStart=${weekStart}`)).status).toBe(404);
		expect((await get(`doctorId=${doctor.id}&weekStart=hoy`)).status).toBe(400);
	});
});

describe("especialidades y médicos", () => {
	it("lista médicos activos con turnos y lugares; el Tópico aparece sin médicos", async () => {
		const withTemplate = await createDoctor();
		await insertTemplate(withTemplate, { weekdays: 1, startMinute: 840, endMinute: 900, validFrom: utcToLimaParts(Date.now()).date });
		const suspended = await createDoctor({ status: "suspended" });
		const { items } = await json<{ items: SpecialtyWithDoctors[] }>(await apiFetch("/specialties", { cookie: student.cookie }));
		const medicine = items.find((item) => item.id === "esp-medicina")!;
		const card = medicine.doctors.find((item) => item.id === withTemplate.id)!;
		expect(card).toMatchObject({ licenseNumber: withTemplate.code, shifts: ["afternoon"] });
		expect(card.rooms).toHaveLength(1);
		expect(card.initials).not.toBe("");
		expect(medicine.doctors.some((item) => item.id === suspended.id)).toBe(false);
		const topico = items.find((item) => item.id === "esp-topico")!;
		expect(topico).toMatchObject({ bookable: false, doctors: [] });
	});
});
