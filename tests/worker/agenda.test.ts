/** Agenda del médico y pacientes en espera (FR-001, FR-002, FR-006). */
import type { AgendaDay, AgendaWeek, DoctorAppointment } from "@shared/clinical";
import { limaToUtc } from "@shared/datetime";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { getDay, getWeek, listWaiting } from "../../src/worker/services/agenda";
import { appointmentAt, createSessionDoctor, insertConsultation } from "./clinical-helpers";
import { insertAbsence } from "./dbu-helpers";
import { apiFetch, json } from "./helpers";
import { createStudent, DAY, insertAppointment, insertBlock } from "./schedule-helpers";

// Martes 10 de marzo de 2026, 10:00 en Lima.
const NOW = limaToUtc("2026-03-10", 600);
const at = (minute: number, date = "2026-03-10") => limaToUtc(date, minute);

describe("agenda del día y de la semana", () => {
	it("muestra bloques en orden con su estado y solo las citas propias", async () => {
		const doctor = await createSessionDoctor();
		const other = await createSessionDoctor();
		const scheduled = await appointmentAt(doctor, (await createStudent()).id, at(540), { reason: "Control" });
		await appointmentAt(doctor, (await createStudent()).id, at(600), { reason: "Motivo oculto", status: "no_show" });
		await insertBlock(doctor, at(480));
		const closed = await insertBlock(doctor, at(660), { status: "closed" });
		await env.DB.batch([
			env.DB.prepare(
				"INSERT INTO cierre_horario (id, medico_id, starts_at, ends_at, reason, created_at, created_by) VALUES ('cie-a', ?1, ?2, ?3, 'Feriado ficticio', 0, ?1)",
			).bind(doctor.id, at(660), at(690)),
			env.DB.prepare("UPDATE bloque_horario SET cierre_id = 'cie-a' WHERE id = ?").bind(closed),
		]);
		await appointmentAt(other, (await createStudent()).id, at(720));

		const day: AgendaDay = await getDay(getDb(env), doctor.id, "2026-03-10", NOW);
		expect(day.slots.map((slot) => [slot.startsAt, slot.state, slot.closureReason])).toEqual([
			[at(480), "free", null],
			[at(540), "booked", null],
			[at(600), "booked", null],
			[at(660), "closed", "Feriado ficticio"],
		]);
		expect(day.slots[1]!.appointments[0]).toMatchObject({ id: scheduled.id, reason: "Control", status: "scheduled" });
		expect(day.slots[2]!.appointments[0]!.reason).toBeNull();
	});

	it("la semana trae de lunes a sábado los mismos horarios que cada día, también en semanas pasadas", async () => {
		const doctor = await createSessionDoctor();
		const other = await createSessionDoctor();
		await appointmentAt(doctor, (await createStudent()).id, at(540, "2026-03-09"), { reason: "Control" });
		await insertBlock(doctor, at(600, "2026-03-12"));
		await appointmentAt(doctor, (await createStudent()).id, at(540, "2026-03-14"));
		await appointmentAt(other, (await createStudent()).id, at(540, "2026-03-10"));
		const week: AgendaWeek = await getWeek(getDb(env), doctor.id, "2026-03-11", NOW);
		expect(week.weekStart).toBe("2026-03-09");
		expect(week.days.map((day) => day.date)).toEqual([
			"2026-03-09",
			"2026-03-10",
			"2026-03-11",
			"2026-03-12",
			"2026-03-13",
			"2026-03-14",
		]);
		expect(week.days.map((day) => day.slots.length)).toEqual([1, 0, 0, 1, 0, 1]);
		for (const day of week.days) expect(day).toEqual(await getDay(getDb(env), doctor.id, day.date, NOW));
	});

	it("en un horario con una cita cancelada y otra vigente, la vigente va primero", async () => {
		const doctor = await createSessionDoctor();
		const blockId = await insertBlock(doctor, at(540));
		const cancelled = await insertAppointment((await createStudent()).id, blockId, { status: "cancelled" });
		const active = await insertAppointment((await createStudent()).id, blockId);
		const week = await getWeek(getDb(env), doctor.id, "2026-03-10", NOW);
		expect(week.days[1]!.slots[0]!.appointments.map((item) => item.id)).toEqual([active, cancelled]);
		expect(week.days[1]!.slots[0]!.state).toBe("booked");
	});

	it("lista la espera por hora de cita y señala las atrasadas", async () => {
		const doctor = await createSessionDoctor();
		const today = await appointmentAt(doctor, (await createStudent()).id, at(570), { arrivedAt: NOW });
		const old = await appointmentAt(doctor, (await createStudent()).id, at(570) - 4 * DAY, { arrivedAt: NOW - 4 * DAY });
		const done = await appointmentAt(doctor, (await createStudent()).id, at(540), { arrivedAt: NOW });
		await insertConsultation(done.id);
		const { items } = await listWaiting(getDb(env), doctor.id, NOW);
		expect(items.map((item) => [item.id, item.overdue, item.actions.canAttend])).toEqual([
			[old.id, true, true],
			[today.id, false, true],
		]);
	});

	it("la API usa hoy por defecto", async () => {
		const doctor = await createSessionDoctor();
		await appointmentAt(doctor, (await createStudent()).id, Math.floor(Date.now() / 1_800_000) * 1_800_000, { arrivedAt: Date.now() });
		const day = await json<AgendaDay>(await apiFetch("/doctor/agenda", { cookie: doctor.cookie }));
		expect(day.slots.length).toBeGreaterThan(0);
		const waiting = await json<{ items: DoctorAppointment[] }>(await apiFetch("/doctor/waiting", { cookie: doctor.cookie }));
		expect(waiting.items).toHaveLength(1);
		expect((await apiFetch("/doctor/agenda/week", { cookie: doctor.cookie })).status).toBe(200);
		expect((await apiFetch("/doctor/agenda?date=hoy", { cookie: doctor.cookie })).status).toBe(400);
	});
});

describe("inasistencia en la agenda (feature 004: FR-001)", () => {
	it("no ofrece marcarla pasado el plazo ni deshacer la del Sistema", async () => {
		const doctor = await createSessionDoctor();
		const old = await appointmentAt(doctor, (await createStudent()).id, at(480, "2026-03-02"));
		const bySystem = await appointmentAt(doctor, (await createStudent()).id, at(510, "2026-03-02"));
		await insertAbsence(bySystem.id, { origin: "system", state: "pending" });
		const day = await getDay(getDb(env), doctor.id, "2026-03-02", Date.now());
		const actions = new Map(day.slots.flatMap((slot) => slot.appointments).map((a) => [a.id, a.actions]));
		expect(actions.get(old.id)).toMatchObject({ canMarkNoShow: false });
		expect(actions.get(bySystem.id)).toMatchObject({ canUndoNoShow: false });
	});
});
