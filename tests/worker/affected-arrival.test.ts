/** Citas con llegada frente a las operaciones de la feature 002 (feature 003, FR-007). */
import type { Appointment } from "@shared/appointments";
import { utcToLimaParts } from "@shared/datetime";
import type { ApiErrorBody } from "@shared/errors";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { appointmentAt, createSessionDoctor, halfHour, type SessionDoctor } from "./clinical-helpers";
import { apiFetch, json } from "./helpers";
import { createAdmin, createStudent, DAY, row } from "./schedule-helpers";

let admin: Awaited<ReturnType<typeof createAdmin>>;
beforeAll(async () => {
	admin = await createAdmin();
});

const post = (path: string, body: unknown, method = "POST") => apiFetch(path, { method, cookie: admin.cookie, body });
const stored = (id: string) =>
	row("SELECT status, arrived_at AS arrivedAt, cancel_counts AS counts FROM cita WHERE id = ?", id);

/** Cita futura (llegada anticipada). */
async function arrived(doctor?: SessionDoctor, offset = 3 * DAY, student?: Awaited<ReturnType<typeof createStudent>>) {
	const owner = doctor ?? (await createSessionDoctor());
	const patient = student ?? (await createStudent());
	const appointment = await appointmentAt(owner, patient.id, halfHour(Date.now() + offset), {
		arrivedAt: Date.now(),
		updatedAt: halfHour(Date.now() + offset),
	});
	return { doctor: owner, student: patient, ...appointment };
}

const suspend = (doctorId: string, ids: string[]) =>
	post(`/admin/users/${doctorId}/status`, {
		status: "suspended",
		reason: "Licencia del profesional",
		version: 1,
		confirmedAppointmentIds: ids,
	});

describe("una cita con llegada", () => {
	it("el estudiante no la cancela ni la reprograma", async () => {
		const { student, id } = await arrived();
		const detail = await json<Appointment>(await apiFetch(`/me/appointments/${id}`, { cookie: student.cookie }));
		expect(detail.actions).toMatchObject({ canCancel: false, canReschedule: false });
		const cancel = await apiFetch(`/me/appointments/${id}/cancel`, {
			cookie: student.cookie,
			body: { reason: "Motivo de prueba", version: detail.version, acknowledgeLate: true },
		});
		expect((await json<ApiErrorBody>(cancel)).error.code).toBe("APPOINTMENT_NOT_MODIFIABLE");
	});

	it("un cierre no la afecta", async () => {
		const { doctor, id, startsAt } = await arrived();
		const response = await post("/admin/closures", {
			doctorId: doctor.id,
			date: utcToLimaParts(startsAt).date,
			reason: "Ausencia del profesional",
		});
		expect(response.status).toBe(201);
		expect(await stored(id)).toMatchObject({ status: "scheduled" });
	});

	it("suspender al médico la incluye aunque ya haya empezado, borra llegada y borrador", async () => {
		const doctor = await createSessionDoctor();
		const student = await createStudent();
		const { id } = await appointmentAt(doctor, student.id, halfHour(Date.now() - 2 * DAY), { arrivedAt: Date.now() - 2 * DAY });
		await env.DB.prepare("INSERT INTO borrador_consulta VALUES (?, ?, '{}', 1, 'e', 1)").bind(id, doctor.id).run();
		const asked = await json<ApiErrorBody>(await suspend(doctor.id, []));
		expect(asked.error.affected?.map((item) => item.id)).toEqual([id]);

		expect((await suspend(doctor.id, [id])).status).toBe(200);
		expect(await stored(id)).toMatchObject({ status: "reschedule_required", arrivedAt: null });
		expect(await row("SELECT 1 AS n FROM borrador_consulta WHERE cita_id = ?", id)).toBeNull();
		expect(await row("SELECT action FROM auditoria_clinica WHERE resource_id = ?", id)).toEqual({ action: "arrival_removed" });
		const cancel = await apiFetch(`/me/appointments/${id}/cancel`, {
			cookie: student.cookie,
			body: { reason: "Motivo de prueba", version: 2, acknowledgeLate: true },
		});
		expect(cancel.status).toBe(200);
		expect(await stored(id)).toMatchObject({ status: "cancelled", counts: 0 });
	});

	it("si ya tiene otra activa de la especialidad, la de espera se cancela sin contar", async () => {
		const doctor = await createSessionDoctor();
		const other = await createSessionDoctor();
		const student = await createStudent();
		const old = await appointmentAt(doctor, student.id, halfHour(Date.now() - DAY), { arrivedAt: Date.now() - DAY });
		const future = await appointmentAt(other, student.id, halfHour(Date.now() + 5 * DAY));
		expect((await suspend(doctor.id, [old.id])).status).toBe(200);
		expect(await stored(old.id)).toEqual({ status: "cancelled", arrivedAt: null, counts: 0 });
		expect(await stored(future.id)).toMatchObject({ status: "scheduled" });
	});

	it("con dos en espera solo la más reciente queda por reprogramar", async () => {
		const doctor = await createSessionDoctor();
		const student = await createStudent();
		const first = await appointmentAt(doctor, student.id, halfHour(Date.now() - 2 * DAY), { arrivedAt: Date.now() });
		const second = await appointmentAt(doctor, student.id, halfHour(Date.now() - DAY), { arrivedAt: Date.now() });
		expect((await suspend(doctor.id, [first.id, second.id])).status).toBe(200);
		expect(await stored(first.id)).toMatchObject({ status: "cancelled", counts: 0 });
		expect(await stored(second.id)).toMatchObject({ status: "reschedule_required" });
	});
});
