/** SC-010 / RNF02: con 20 médicos y 4 semanas publicadas, las consultas del estudiante responden a tiempo. */
import { addLimaDays, limaToUtc, limaWeekStart } from "@shared/datetime";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { apiFetch } from "./helpers";
import { createDoctor, createStudent, insertAppointment, insertTemplate, type TestDoctor } from "./schedule-helpers";

/** Objetivo p95 de la API (plan, RNF02). */
const BUDGET_MS = 500;
const monday = limaWeekStart(Date.now() + 7 * 86_400_000);
let student: Awaited<ReturnType<typeof createStudent>>;
const doctors: TestDoctor[] = [];

/** 4 semanas de lunes a sábado, 10 horas al día: 480 bloques por médico. */
async function publish(doctor: TestDoctor) {
	const scheduleId = await insertTemplate(doctor, { deactivated: true });
	const starts: number[] = [];
	for (let day = 0; day < 28; day += 1) {
		if (day % 7 === 6) continue;
		for (let minute = 480; minute < 1080; minute += 30) starts.push(limaToUtc(addLimaDays(monday, day), minute));
	}
	await env.DB.prepare(
		`INSERT INTO bloque_horario (id, horario_id, medico_id, consultorio_id, starts_at, ends_at, status)
		 SELECT lower(hex(randomblob(16))), ?1, ?2, ?3, value, value + 1800000, 'open' FROM json_each(?4)`,
	)
		.bind(scheduleId, doctor.id, doctor.roomId, JSON.stringify(starts))
		.run();
}

beforeAll(async () => {
	for (let index = 0; index < 20; index += 1) {
		const doctor = await createDoctor();
		await publish(doctor);
		doctors.push(doctor);
	}
	student = await createStudent();
	const blocks = await env.DB.prepare("SELECT id FROM bloque_horario WHERE medico_id = ? ORDER BY starts_at LIMIT 40")
		.bind(doctors[0]!.id)
		.all<{ id: string }>();
	for (const block of blocks.results) await insertAppointment(student.id, block.id, { status: "cancelled" });
}, 60_000);

async function p95(path: string): Promise<number> {
	const times: number[] = [];
	for (let index = 0; index < 20; index += 1) {
		const started = performance.now();
		const response = await apiFetch(path, { cookie: student.cookie });
		expect(response.status).toBe(200);
		await response.text();
		times.push(performance.now() - started);
	}
	return times.sort((a, b) => a - b)[18]!;
}

describe("rendimiento", () => {
	it.each([
		["disponibilidad semanal", () => `/availability?doctorId=${doctors[10]!.id}&weekStart=${monday}`],
		["especialidades y médicos", () => "/specialties"],
		["lista de citas", () => "/me/appointments"],
		["inicio del estudiante", () => "/me/dashboard"],
	])("%s responde en menos de 500 ms (p95)", async (_label, path) => {
		expect(await p95(path())).toBeLessThan(BUDGET_MS);
	});
});
