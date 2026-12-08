/** Avisos creados por la base de datos en cada transición (FR-009, FR-011; research R4). */
import type { Appointment } from "@shared/appointments";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { changeAttendance, type AttendanceAction } from "../../src/worker/services/attendance";
import { appointmentAt, createSessionDoctor, halfHour, insertConsultation, type SessionDoctor } from "./clinical-helpers";
import { notificationsOf, setAbsenceControlStart } from "./dbu-helpers";
import { apiFetch, json } from "./helpers";
import { book, createStudent, DAY, insertBlock, insertPenalty } from "./schedule-helpers";

let doctor: SessionDoctor;
let offset = 3;
const nextStart = () => halfHour(Date.now()) + (offset += 1) * DAY;

beforeAll(async () => {
	await setAbsenceControlStart();
	doctor = await createSessionDoctor();
});

const types = async (userId: string) => (await notificationsOf(userId)).map((item) => item.type);

const update = (sql: string, ...params: unknown[]) => env.DB.prepare(sql).bind(...params).run();

describe("avisos de citas", () => {
	it("reservar, reprogramar y cancelar dejan tres avisos con sus datos y tres correos en cola", async () => {
		const student = await createStudent();
		const startsAt = nextStart();
		const booked = await json<Appointment>(await book(student.cookie, await insertBlock(doctor, startsAt)));
		const post = (path: string, body: unknown) =>
			apiFetch(`/me/appointments/${booked.id}/${path}`, { method: "POST", cookie: student.cookie, body });
		const moved = await post("reschedule", { blockId: await insertBlock(doctor, nextStart()), version: booked.version, acknowledgeLate: false });
		const { version } = await json<Appointment>(moved);
		await post("cancel", { reason: "Motivo personal ficticio", version, acknowledgeLate: false });

		const notifications = await notificationsOf(student.id);
		expect(notifications.map((item) => item.type)).toEqual([
			"appointment_booked",
			"appointment_rescheduled",
			"appointment_cancelled",
		]);
		expect(notifications.map((item) => item.status)).toEqual(["pending", "pending", "pending"]);
		expect(JSON.parse(notifications[0]!.data)).toEqual({
			patient: `${student.firstNames} ${student.lastNames}`,
			code: booked.code,
			startsAt,
			doctor: `${doctor.firstNames} ${doctor.lastNames}`,
			specialty: booked.specialty.name,
			room: booked.room,
			dbuReason: null,
		});
		// El motivo que escribió el estudiante no viaja en el aviso.
		expect(notifications.map((item) => item.data).join()).not.toContain("Motivo personal");
	});

	it("la reprogramación requerida y la cancelación de la DBU llevan el motivo de la DBU", async () => {
		const student = await createStudent();
		const { id } = await appointmentAt(doctor, student.id, nextStart());
		await update("UPDATE cita SET status = 'reschedule_required', dbu_reason = 'Feriado ficticio' WHERE id = ?", id);
		await update(
			`UPDATE cita SET status = 'cancelled', cancelled_at = 1, cancelled_by = ?, cancel_reason = 'DBU: Baja ficticia',
				cancel_late = 0, cancel_counts = 0 WHERE id = ?`,
			doctor.id,
			id,
		);
		const notifications = await notificationsOf(student.id);
		expect(notifications.map((item) => item.type)).toEqual(["appointment_booked", "reschedule_required", "appointment_cancelled"]);
		expect(notifications.slice(1).map((item) => JSON.parse(item.data).dbuReason)).toEqual(["Feriado ficticio", "DBU: Baja ficticia"]);
	});

	it("la misma hora con otro médico avisa una vez; un cambio de consultorio, ninguna", async () => {
		const student = await createStudent();
		const startsAt = nextStart();
		const { id } = await appointmentAt(doctor, student.id, startsAt);
		const other = await createSessionDoctor();
		const blockId = await insertBlock(other, startsAt);
		await update("UPDATE cita SET bloque_id = ?, medico_id = ? WHERE id = ?", blockId, other.id, id);
		expect(await types(student.id)).toEqual(["appointment_booked", "appointment_rescheduled"]);
		await update("UPDATE cita SET consultorio_id = ? WHERE id = ?", doctor.roomId, id);
		expect(await types(student.id)).toHaveLength(2);
	});

	it("marcar o deshacer llegada o inasistencia y guardar la consulta no avisan", async () => {
		const student = await createStudent();
		const startsAt = halfHour(Date.now()) - 2 * 60 * 60_000;
		const { id } = await appointmentAt(doctor, student.id, startsAt);
		const act = (kind: AttendanceAction) =>
			changeAttendance(getDb(env), { doctorId: doctor.id, appointmentId: id, kind, now: Date.now() });
		for (const kind of ["noShow", "undoNoShow", "arrival", "undoArrival"] as const) await act(kind);
		await insertConsultation(id);
		expect(await types(student.id)).toEqual(["appointment_booked"]);
	});
});

describe("avisos de penalidad", () => {
	it("avisa la creación y la revocación con sus fechas y sin la nota", async () => {
		const student = await createStudent();
		const id = await insertPenalty(student.id, { startsAt: 1000, endsAt: 2000 });
		await update(
			"UPDATE penalidad SET status = 'revoked', revoked_at = ?, revoked_by = ?, revoke_reason = 'Nota privada ficticia' WHERE id = ?",
			Date.now() + 1000,
			doctor.id,
			id,
		);
		const notifications = await notificationsOf(student.id);
		expect(notifications.map((item) => item.type)).toEqual(["penalty", "penalty_revoked"]);
		expect(JSON.parse(notifications[1]!.data)).toEqual({
			patient: `${student.firstNames} ${student.lastNames}`,
			days: 30,
			startsAt: 1000,
			endsAt: 2000,
		});
	});

	it("una penalidad histórica no avisa", async () => {
		const student = await createStudent();
		await insertPenalty(student.id, { status: "completed" });
		expect(await types(student.id)).toEqual([]);
	});
});

describe("cola de correo según la preferencia (FR-013)", () => {
	it("sin fila está activada; la requerida y la revocación usan las de reprogramación y penalidad", async () => {
		const student = await createStudent();
		for (const type of ["appointment_rescheduled", "penalty"]) {
			await update("INSERT INTO preferencia_notificacion (usuario_id, notification_type, email_enabled) VALUES (?, ?, 0)", student.id, type);
		}
		const { id } = await appointmentAt(doctor, student.id, nextStart());
		await update("UPDATE cita SET status = 'reschedule_required', dbu_reason = 'Motivo' WHERE id = ?", id);
		const penalty = await insertPenalty(student.id);
		await update(
			"UPDATE penalidad SET status = 'revoked', revoked_at = ?, revoked_by = ?, revoke_reason = 'Nota privada ficticia' WHERE id = ?",
			Date.now() + 1000,
			doctor.id,
			penalty,
		);
		expect((await notificationsOf(student.id)).map((item) => [item.type, item.status])).toEqual([
			["appointment_booked", "pending"],
			["reschedule_required", null],
			["penalty", null],
			["penalty_revoked", null],
		]);
	});
});
