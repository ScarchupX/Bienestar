/** Tareas programadas: ventana publicada (feature 002), inasistencias y penalidades (feature 004, R1). */
import { addLimaDays, limaToUtc, utcToLimaParts } from "@shared/datetime";
import { publicationEnd } from "@shared/slots";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import app from "../../src/worker/index";
import { getDb } from "../../src/worker/db/client";
import { extendPublicationWindow } from "../../src/worker/scheduled";
import { appointmentAt, createSessionDoctor, insertConsultation, markArrived } from "./clinical-helpers";
import { insertAbsence, setAbsenceControlStart } from "./dbu-helpers";
import { createDoctor, createStudent, insertPenalty, insertTemplate, row } from "./schedule-helpers";

const DAY = 86_400_000;
const DAILY = "0 5 * * *";
const FREQUENT = "*/15 * * * *";
const today = utcToLimaParts(Date.now()).date;
const noon = limaToUtc(today, 720);

const count = async (scheduleId: string, extra = "") =>
	(await row<{ n: number }>(`SELECT COUNT(*) AS n FROM bloque_horario WHERE horario_id = ? ${extra}`, scheduleId))!.n;

async function template(options: Parameters<typeof insertTemplate>[1] = {}) {
	const doctor = await createDoctor();
	const id = await insertTemplate(doctor, { weekdays: 127 >> 1, startMinute: 480, endMinute: 540, ...options });
	await env.DB.prepare("UPDATE horario_atencion SET generated_until_at = ? WHERE id = ?").bind(limaToUtc(today), id).run();
	return { id, doctor };
}

/** Bloques (2 por día) de lunes a sábado entre `from` y el final de la ventana de `at`. */
function expected(from: string, at: number): number {
	let total = 0;
	for (let date = from; limaToUtc(date) < publicationEnd(at); date = addLimaDays(date, 1)) {
		if (utcToLimaParts(limaToUtc(date)).weekday <= 6) total += 2;
	}
	return total;
}

describe("proceso programado", () => {
	it("publica la ventana, es idempotente y avanza un día", async () => {
		const { id } = await template();
		const db = getDb(env);
		const at = limaToUtc(today, 10);
		await extendPublicationWindow(db, at);
		expect(await count(id)).toBe(expected(today, at));
		await extendPublicationWindow(db, at);
		expect(await count(id)).toBe(expected(today, at));
		await extendPublicationWindow(db, at + DAY);
		expect(await count(id)).toBe(expected(today, at + DAY));
		const state = await row<{ until: number }>("SELECT generated_until_at AS until FROM horario_atencion WHERE id = ?", id);
		expect(state!.until).toBe(publicationEnd(at + DAY));
	});

	it("recupera varios días perdidos y aplica los cierres vigentes", async () => {
		const { id, doctor } = await template();
		const db = getDb(env);
		const at = limaToUtc(today, 10);
		await extendPublicationWindow(db, at);
		const later = at + 6 * DAY;
		const closedDate = addLimaDays(today, 30);
		await env.DB.prepare(
			"INSERT INTO cierre_horario (id, medico_id, starts_at, ends_at, reason, created_at, created_by) VALUES (?, NULL, ?, ?, 'Feriado', ?, ?)",
		)
			.bind(crypto.randomUUID(), limaToUtc(closedDate), limaToUtc(closedDate, 1440), at, doctor.id)
			.run();
		await extendPublicationWindow(db, later);
		expect(await count(id)).toBe(expected(today, later));
		const isSunday = utcToLimaParts(limaToUtc(closedDate)).weekday === 7;
		expect(await count(id, "AND status = 'closed'")).toBe(isSunday ? 0 : 2);
	});

	it("ignora las programaciones dadas de baja o vencidas", async () => {
		const off = await template({ deactivated: true });
		const expired = await template({ validFrom: "2020-01-01", validTo: "2020-02-01" });
		await extendPublicationWindow(getDb(env), noon);
		expect(await count(off.id)).toBe(0);
		expect(await count(expired.id)).toBe(0);
	});

	it("el Worker expone el manejador scheduled", async () => {
		const { id } = await template();
		expect(typeof app.scheduled).toBe("function");
		await app.scheduled({ scheduledTime: noon, cron: DAILY }, env);
		expect(await count(id)).toBeGreaterThan(0);
	});
});

describe("inasistencias automáticas (FR-001)", () => {
	const run = (scheduledTime: number) => app.scheduled({ scheduledTime, cron: FREQUENT }, env);
	const stored = (id: string) =>
		row(
			`SELECT c.status, i.origin, i.state, i.cycle FROM cita c LEFT JOIN inasistencia i ON i.cita_id = c.id WHERE c.id = ?`,
			id,
		);

	it("marca las citas sin registro desde las 00:00 del cuarto día, sin sancionar y una sola vez", async () => {
		await setAbsenceControlStart();
		const doctor = await createSessionDoctor();
		const student = await createStudent();
		const missed = await appointmentAt(doctor, student.id, limaToUtc("2026-03-10", 600));
		const other = await appointmentAt(doctor, (await createStudent()).id, limaToUtc("2026-03-10", 630));
		await markArrived(other.id, other.startsAt);
		const attended = await appointmentAt(doctor, (await createStudent()).id, limaToUtc("2026-03-10", 660));
		await insertConsultation(attended.id);

		await run(limaToUtc("2026-03-14") - 1);
		expect(await stored(missed.id)).toMatchObject({ status: "scheduled", state: null });
		await run(limaToUtc("2026-03-14"));
		await run(limaToUtc("2026-03-14"));
		expect(await stored(missed.id)).toEqual({ status: "no_show", origin: "system", state: "pending", cycle: "2026-1" });
		expect(await stored(other.id)).toMatchObject({ status: "scheduled", state: null });
		expect(await stored(attended.id)).toMatchObject({ status: "attended", state: null });
		expect(await row("SELECT 1 FROM penalidad WHERE estudiante_id = ?", student.id)).toBeNull();
	});

	it("no toca las citas anteriores al corte", async () => {
		const doctor = await createSessionDoctor();
		const old = await appointmentAt(doctor, (await createStudent()).id, limaToUtc("2026-03-02", 600));
		await setAbsenceControlStart(old.startsAt + 1);
		await run(limaToUtc("2026-03-14"));
		expect(await stored(old.id)).toMatchObject({ status: "scheduled", state: null });
		await setAbsenceControlStart();
	});

	it("no cambia la decisión sobre una falta justificada", async () => {
		await setAbsenceControlStart();
		const doctor = await createSessionDoctor();
		const { id } = await appointmentAt(doctor, (await createStudent()).id, limaToUtc("2026-03-03", 600));
		await insertAbsence(id, { state: "justified" });
		await env.DB.prepare("UPDATE cita SET status = 'scheduled', no_show_at = NULL WHERE id = ?").bind(id).run();
		await run(limaToUtc("2026-03-14"));
		expect(await stored(id)).toMatchObject({ status: "no_show", state: "justified" });
	});
});

describe("tarea diaria (FR-004)", () => {
	const penalty = (id: string) => row("SELECT status, completed_at AS completedAt FROM penalidad WHERE id = ?", id);

	it("cumple las penalidades vencidas y guarda cuándo", async () => {
		const student = await createStudent();
		const due = await insertPenalty(student.id, { startsAt: noon - 30 * DAY, endsAt: noon });
		const running = await insertPenalty(student.id, { startsAt: noon - DAY, endsAt: noon + 1 });
		await app.scheduled({ scheduledTime: noon, cron: DAILY }, env);
		expect(await penalty(due)).toEqual({ status: "completed", completedAt: noon });
		expect(await penalty(running)).toEqual({ status: "active", completedAt: null });
	});

	it("un paso que falla no impide los siguientes", async () => {
		const { id } = await template();
		await insertPenalty((await createStudent()).id, { startsAt: noon - 30 * DAY, endsAt: noon });
		await env.DB.prepare("CREATE TRIGGER falla BEFORE UPDATE ON penalidad BEGIN SELECT RAISE(ABORT, 'falla de prueba'); END").run();
		await app.scheduled({ scheduledTime: noon, cron: DAILY }, env);
		await env.DB.prepare("DROP TRIGGER falla").run();
		expect(await count(id)).toBeGreaterThan(0);
	});
});
