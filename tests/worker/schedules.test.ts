/** CU-15 (RF21): programaciones y agenda (FR-001 a FR-006, FR-037). */
import { addLimaDays, limaToUtc, limaWeekStart, utcToLimaParts } from "@shared/datetime";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { apiFetch, json } from "./helpers";
import { createAdmin, createDoctor, createStudent, insertAppointment, row, seedSpecialty, type TestDoctor } from "./schedule-helpers";

const today = utcToLimaParts(Date.now()).date;
const tomorrow = addLimaDays(today, 1);
let admin: { cookie: string };

beforeAll(async () => {
	admin = await createAdmin();
});

function input(doctor: TestDoctor, over: Record<string, unknown> = {}) {
	return {
		doctorId: doctor.id,
		roomId: doctor.roomId,
		weekdays: [1, 3],
		shift: "morning",
		startTime: "08:00",
		endTime: "12:00",
		validFrom: tomorrow,
		validTo: addLimaDays(today, 60),
		...over,
	};
}

const create = (body: unknown) => apiFetch("/admin/schedules", { body, cookie: admin.cookie });

/** Días de la ventana publicada, desde mañana, que caen en esos días de la semana. */
function publishedDays(weekdays: number[]): number {
	let total = 0;
	for (let offset = 1; offset < 28; offset += 1) {
		if (weekdays.includes(utcToLimaParts(limaToUtc(addLimaDays(today, offset))).weekday)) total += 1;
	}
	return total;
}

interface Created {
	schedule: { id: string; version: number };
	generatedBlocks: number;
}

type ApiError = { error: { code: string; message: string; fields?: Record<string, string>; affected?: unknown[] } };

const futureBlocks = async (scheduleId: string) =>
	(await row<{ n: number }>("SELECT COUNT(*) AS n FROM bloque_horario WHERE horario_id = ? AND retired_at IS NULL", scheduleId))!.n;

const firstBlock = async (scheduleId: string, minute = 480) => {
	const { results } = await env.DB.prepare("SELECT id, starts_at AS startsAt FROM bloque_horario WHERE horario_id = ? AND retired_at IS NULL ORDER BY starts_at")
		.bind(scheduleId)
		.all<{ id: string; startsAt: number }>();
	return results.find((block) => utcToLimaParts(block.startsAt).minute === minute)!;
};

describe("crear programación (RN01)", () => {
	it("genera los bloques de las próximas 4 semanas y los cuenta", async () => {
		const doctor = await createDoctor();
		const response = await create(input(doctor));
		expect(response.status).toBe(201);
		const body = await json<Created>(response);
		expect(body.generatedBlocks).toBe(publishedDays([1, 3]) * 8);
		expect(await futureBlocks(body.schedule.id)).toBe(body.generatedBlocks);
		expect(body.schedule.version).toBe(1);
		const event = await row("SELECT 1 AS ok FROM evento_seguridad WHERE type = 'SCHEDULE_CREATED' AND target_usuario_id = ?", doctor.id);
		expect(event).toBeTruthy();
	});

	it("rechaza cruces por médico y por consultorio e identifica la programación", async () => {
		const doctor = await createDoctor();
		const other = await createDoctor();
		expect((await create(input(doctor))).status).toBe(201);
		for (const body of [
			input(doctor, { roomId: other.roomId, startTime: "11:00", endTime: "12:30" }),
			input(other, { roomId: doctor.roomId, startTime: "11:00", endTime: "12:30" }),
		]) {
			const response = await create(body);
			expect(response.status).toBe(409);
			const { error } = await json<ApiError>(response);
			expect(error.code).toBe("SCHEDULE_OVERLAP");
			expect(error.message).toMatch(/lunes, miércoles de 08:00 a 12:00, vigente del \d{2}\/\d{2}\/\d{4} al \d{2}\/\d{2}\/\d{4}/i);
		}
	});

	it("dos altas solapadas en paralelo dejan una sola", async () => {
		const doctor = await createDoctor();
		const responses = await Promise.all([create(input(doctor)), create(input(doctor))]);
		expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
		const total = await row<{ n: number }>("SELECT COUNT(*) AS n FROM horario_atencion WHERE medico_id = ?", doctor.id);
		expect(total!.n).toBe(1);
	});

	it("valida rango, días y horario de la especialidad, vigencia, médico y especialidad", async () => {
		const doctor = await createDoctor();
		const suspended = await createDoctor({ status: "suspended" });
		const noBooking = await createDoctor({ specialtyId: await seedSpecialty("esp-sin-cita", "Sin cita de prueba", false) });
		const cases: [unknown, string][] = [
			[input(doctor, { endTime: "08:00" }), "endTime"],
			[input(doctor, { weekdays: [6] }), "weekdays"],
			[input(doctor, { startTime: "07:00" }), "startTime"],
			[input(doctor, { shift: "afternoon", startTime: "17:00", endTime: "19:00" }), "endTime"],
			[input(doctor, { validFrom: addLimaDays(today, -1) }), "validFrom"],
			[input(doctor, { validTo: addLimaDays(tomorrow, 200) }), "validTo"],
			[input(doctor, { roomId: "no-existe" }), "roomId"],
			[input(suspended), "doctorId"],
			[input(noBooking), "doctorId"],
		];
		for (const [body, field] of cases) {
			const response = await create(body);
			expect(response.status, field).toBe(400);
			expect((await json<ApiError>(response)).error.fields, field).toHaveProperty(field);
		}
	});
});

describe("modificar y dar de baja (FR-006)", () => {
	it("solo cambian los bloques futuros; la versión antigua se rechaza", async () => {
		const doctor = await createDoctor();
		const { schedule, generatedBlocks } = await json<Created>(await create(input(doctor)));
		const kept = await firstBlock(schedule.id);
		const patch = await apiFetch(`/admin/schedules/${schedule.id}`, {
			method: "PATCH",
			cookie: admin.cookie,
			body: { ...input(doctor, { endTime: "10:00" }), version: 1 },
		});
		expect(patch.status).toBe(200);
		expect(await futureBlocks(schedule.id)).toBe(generatedBlocks / 2);
		// El bloque que sigue en la plantilla se conserva (mismo id).
		expect((await firstBlock(schedule.id)).id).toBe(kept.id);

		const stale = await apiFetch(`/admin/schedules/${schedule.id}`, {
			method: "PATCH",
			cookie: admin.cookie,
			body: { ...input(doctor), version: 1 },
		});
		expect(stale.status).toBe(409);
		expect((await json<ApiError>(stale)).error.code).toBe("SCHEDULE_CHANGED");

		const off = await apiFetch(`/admin/schedules/${schedule.id}/deactivate`, { cookie: admin.cookie, body: { version: 2 } });
		expect(off.status).toBe(204);
		expect(await futureBlocks(schedule.id)).toBe(0);
		const list = await json<{ items: unknown[] }>(await apiFetch(`/admin/schedules?doctorId=${doctor.id}`, { cookie: admin.cookie }));
		expect(list.items).toHaveLength(0);
	});

	it("con citas en los bloques que se quitarían responde APPOINTMENTS_AFFECTED sin cambios ni motivo de consulta", async () => {
		const doctor = await createDoctor();
		const student = await createStudent();
		const { schedule, generatedBlocks } = await json<Created>(await create(input(doctor)));
		const block = await firstBlock(schedule.id, 660);
		await insertAppointment(student.id, block.id, { reason: "MOTIVO-PRIVADO-123" });
		for (const response of [
			await apiFetch(`/admin/schedules/${schedule.id}`, {
				method: "PATCH",
				cookie: admin.cookie,
				body: { ...input(doctor, { endTime: "10:00" }), version: 1 },
			}),
			await apiFetch(`/admin/schedules/${schedule.id}/deactivate`, { cookie: admin.cookie, body: { version: 1 } }),
		]) {
			expect(response.status).toBe(409);
			const text = await response.text();
			expect(text).not.toContain("MOTIVO-PRIVADO-123");
			const { error } = JSON.parse(text) as ApiError;
			expect(error.code).toBe("APPOINTMENTS_AFFECTED");
			expect(error.affected).toEqual([expect.objectContaining({ studentCode: student.code, startsAt: block.startsAt })]);
		}
		expect(await futureBlocks(schedule.id)).toBe(generatedBlocks);
	});
});

describe("agenda, catálogos y médicos no activos", () => {
	it("la agenda muestra quién ocupa cada bloque y nunca el motivo de consulta (FR-037)", async () => {
		const doctor = await createDoctor();
		const student = await createStudent();
		const { schedule } = await json<Created>(await create(input(doctor, { weekdays: [1, 2, 3, 4, 5] })));
		const nextMonday = limaWeekStart(Date.now() + 7 * 86_400_000);
		const block = (await row<{ id: string }>(
			"SELECT id FROM bloque_horario WHERE horario_id = ? AND starts_at >= ? ORDER BY starts_at LIMIT 1",
			schedule.id,
			limaToUtc(nextMonday),
		))!;
		await insertAppointment(student.id, block.id, { reason: "MOTIVO-PRIVADO-456" });
		const response = await apiFetch(`/admin/agenda?doctorId=${doctor.id}&weekStart=${nextMonday}`, { cookie: admin.cookie });
		expect(response.status).toBe(200);
		const text = await response.text();
		expect(text).not.toContain("MOTIVO-PRIVADO-456");
		const { blocks } = JSON.parse(text) as { blocks: { id: string; state: string; appointment: Record<string, unknown> | null }[] };
		const occupied = blocks.find((item) => item.id === block.id)!;
		expect(occupied.state).toBe("occupied");
		expect(Object.keys(occupied.appointment!).sort()).toEqual(["code", "id", "startsAt", "studentCode", "studentName"]);
		expect(occupied.appointment!.studentCode).toBe(student.code);
		expect(blocks.filter((item) => item.state === "available").length).toBeGreaterThan(0);
	});

	it("un médico suspendido con programaciones figura como no activo: solo consulta y baja", async () => {
		const doctor = await createDoctor();
		const replacement = await createDoctor();
		const { schedule } = await json<Created>(await create(input(doctor)));
		await env.DB.prepare("UPDATE usuario SET status = 'suspended', status_reason = 'Licencia' WHERE id = ?").bind(doctor.id).run();

		const catalogs = await json<{ doctors: { id: string; active: boolean }[]; rooms: { id: string }[] }>(
			await apiFetch("/admin/schedule-catalogs", { cookie: admin.cookie }),
		);
		expect(catalogs.doctors.find((d) => d.id === doctor.id)?.active).toBe(false);
		expect(catalogs.doctors.find((d) => d.id === replacement.id)?.active).toBe(true);
		expect(catalogs.rooms.length).toBeGreaterThanOrEqual(5);
		const list = await json<{ items: { id: string }[] }>(await apiFetch(`/admin/schedules?doctorId=${doctor.id}`, { cookie: admin.cookie }));
		expect(list.items.map((item) => item.id)).toEqual([schedule.id]);

		expect((await create(input(doctor, { weekdays: [2] }))).status).toBe(400);
		const patch = await apiFetch(`/admin/schedules/${schedule.id}`, { method: "PATCH", cookie: admin.cookie, body: { ...input(doctor), version: 1 } });
		expect(patch.status).toBe(400);

		const off = await apiFetch(`/admin/schedules/${schedule.id}/deactivate`, { cookie: admin.cookie, body: { version: 1 } });
		expect(off.status).toBe(204);
		expect((await create(input(replacement, { roomId: doctor.roomId }))).status).toBe(201);
		const after = await json<{ doctors: { id: string }[] }>(await apiFetch("/admin/schedule-catalogs", { cookie: admin.cookie }));
		expect(after.doctors.some((d) => d.id === doctor.id)).toBe(false);
	});
});
