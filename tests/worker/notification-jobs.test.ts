/** Recordatorios y envío de la cola de correo (FR-010, FR-013, FR-014; research R5, R6). */
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "../../src/worker/db/client";
import type { EmailBinding } from "../../src/worker/email/cloudflare-email-sender";
import type { Bindings } from "../../src/worker/env";
import app from "../../src/worker/index";
import { processEmailQueue } from "../../src/worker/services/email-queue";
import { insertReminders } from "../../src/worker/services/notifications";
import { appointmentAt, createSessionDoctor, halfHour, type SessionDoctor } from "./clinical-helpers";
import { notificationsOf } from "./dbu-helpers";
import { createAdmin, createStudent, DAY, row } from "./schedule-helpers";

const HOUR = 3_600_000;

let doctor: SessionDoctor;
let admins: string[];
let offset = 3;
const nextStart = () => halfHour(Date.now()) + (offset += 1) * DAY;

beforeAll(async () => {
	doctor = await createSessionDoctor();
	admins = [(await createAdmin()).id, (await createAdmin()).id];
});

const update = (sql: string, ...params: unknown[]) => env.DB.prepare(sql).bind(...params).run();
const reminders = async (userId: string) =>
	(await notificationsOf(userId)).filter((item) => item.type === "appointment_reminder");

async function patient(startsAt = nextStart()) {
	const student = await createStudent();
	const { id } = await appointmentAt(doctor, student.id, startsAt);
	return { student, id, startsAt };
}

/** Deja la cola vacía para que cada caso procese solo lo suyo. */
const drain = () => update("UPDATE notificacion_salida SET status = 'sent' WHERE status IN ('pending','sending')");

const enabled = (send: EmailBinding["send"]): Bindings => ({
	...(env as unknown as Bindings),
	EMAIL_ENABLED: "true",
	EMAIL_FROM: "avisos@ejemplo.test",
	EMAIL: { send },
});

const queued = (userId: string) =>
	row<{ status: string; error: string | null; subject: string | null; toEmail: string | null; body: string | null }>(
		`SELECT s.status, s.error, s.subject, s.to_email AS toEmail, s.body_text AS body
		 FROM notificacion n JOIN notificacion_salida s ON s.notificacion_id = n.id WHERE n.usuario_id = ?`,
		userId,
	);

const alerts = async (adminId: string) => (await notificationsOf(adminId)).filter((item) => item.type === "email_failed");

describe("recordatorio (FR-010)", () => {
	it("uno solo, entre 24 y 23 horas antes, aunque la tarea se repita", async () => {
		const { student, startsAt } = await patient();
		await insertReminders(getDb(env), startsAt - 24 * HOUR - 1);
		expect(await reminders(student.id)).toHaveLength(0);
		const run = () => app.scheduled({ scheduledTime: startsAt - 23.5 * HOUR, cron: "*/15 * * * *" }, env);
		await run();
		await run();
		expect(await reminders(student.id)).toHaveLength(1);
	});

	it.each([
		["se reservó con menos de 24 horas", "UPDATE cita SET created_at = starts_at - 43200000 WHERE id = ?", 23.5],
		[
			"se reprogramó con menos de 24 horas",
			`INSERT INTO historial_cambio_cita (id, cita_id, type, occurred_at, actor_id)
			 SELECT 'h-' || id, id, 'rescheduled', starts_at - 43200000, estudiante_id FROM cita WHERE id = ?`,
			23.5,
		],
		[
			"está cancelada",
			`UPDATE cita SET status = 'cancelled', cancelled_at = 1, cancelled_by = estudiante_id, cancel_reason = 'Motivo ficticio',
				cancel_late = 0, cancel_counts = 0 WHERE id = ?`,
			23.5,
		],
		["ya empezó", "UPDATE cita SET updated_at = updated_at WHERE id = ?", -1],
	] as const)("ninguno si %s", async (_label, change, hoursBefore) => {
		const { student, id, startsAt } = await patient();
		await update(change, id);
		await insertReminders(getDb(env), startsAt - hoursBefore * HOUR);
		expect(await reminders(student.id)).toHaveLength(0);
	});
});

describe("cola de correo (FR-013, FR-014)", () => {
	it("habilitado, envía por el adaptador real", async () => {
		await drain();
		const { student } = await patient();
		const send = vi.fn(async () => ({ messageId: "m-1" }));
		await processEmailQueue(getDb(env), enabled(send), Date.now());
		expect(send).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ to: student.email, from: "avisos@ejemplo.test", subject: "Cita reservada" }),
		);
		expect(await queued(student.id)).toMatchObject({ status: "sent", toEmail: student.email, subject: "Cita reservada" });
		expect((await queued(student.id))!.body).toContain(student.firstNames);
	});

	it("deshabilitado, queda en la bandeja simulada", async () => {
		await drain();
		const { student } = await patient();
		const send = vi.fn();
		await processEmailQueue(getDb(env), { ...enabled(send), EMAIL_ENABLED: "false" }, Date.now());
		expect(send).not.toHaveBeenCalled();
		expect(await queued(student.id)).toMatchObject({ status: "simulated" });
		expect(await row("SELECT to_email AS toEmail, contains_link AS link FROM correo_simulado WHERE usuario_id = ?", student.id)).toEqual({
			toEmail: student.email,
			link: 0,
		});
	});

	it("si el envío falla o el correo no es válido, registra el error y alerta a cada administrador", async () => {
		await drain();
		const failing = await patient();
		const invalid = await patient();
		await update("UPDATE usuario SET email = ? WHERE id = ?", `con..puntos-${Date.now()}@unsch.edu.pe`, invalid.student.id);
		const before = await Promise.all(admins.map(async (id) => (await alerts(id)).length));
		await processEmailQueue(
			getDb(env),
			enabled(async () => {
				throw new Error("Servicio de correo no disponible");
			}),
			Date.now(),
		);
		expect(await queued(failing.student.id)).toMatchObject({ status: "failed", error: "Servicio de correo no disponible" });
		expect(await queued(invalid.student.id)).toMatchObject({ status: "failed", error: "El correo está vacío o no es válido." });
		expect(await row("SELECT status FROM cita WHERE id = ?", failing.id)).toEqual({ status: "scheduled" });
		for (const [index, id] of admins.entries()) {
			const added = (await alerts(id)).slice(before[index]);
			expect(added).toHaveLength(2);
			// La alerta no se envía por correo ni lleva datos de la cita.
			expect(added.map((item) => item.status)).toEqual([null, null]);
			expect(Object.keys(JSON.parse(added[0]!.data)).sort()).toEqual(["error", "notificationType", "recipient"]);
		}
	});

	it("un envío interrumpido pasa a fallido sin reintentarse", async () => {
		await drain();
		const { student } = await patient();
		await update(
			"UPDATE notificacion_salida SET status = 'sending' WHERE notificacion_id IN (SELECT id FROM notificacion WHERE usuario_id = ?)",
			student.id,
		);
		const send = vi.fn();
		await processEmailQueue(getDb(env), enabled(send), Date.now());
		expect(send).not.toHaveBeenCalled();
		expect(await queued(student.id)).toMatchObject({ status: "failed", error: "El envío quedó interrumpido." });
	});

	it("procesa lotes de 40", async () => {
		await drain();
		const { student } = await patient();
		await update(
			`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 40)
			 INSERT INTO notificacion (id, usuario_id, type, data, created_at)
			 SELECT 'lote-' || i, usuario_id, type, data, created_at + i FROM n, notificacion WHERE usuario_id = ?`,
			student.id,
		);
		const pending = () => row("SELECT COUNT(*) AS n FROM notificacion_salida WHERE status = 'pending'");
		await processEmailQueue(getDb(env), env as unknown as Bindings, Date.now());
		expect(await pending()).toEqual({ n: 1 });
	});
});
