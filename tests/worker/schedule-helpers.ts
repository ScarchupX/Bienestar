/** Utilidades de las pruebas de agenda y citas (feature 002). Datos ficticios. */
import { env } from "cloudflare:workers";
import { limaToUtc } from "@shared/datetime";
import { apiFetch, createTestUser, loginAs, seedCatalogs, type TestUser } from "./helpers";

export const HALF_HOUR = 30 * 60_000;
export const DAY = 24 * 60 * 60_000;

/** Instante alineado a la media hora, `offset` milisegundos después de `now`. */
export function slotAt(offset: number, now = Date.now()): number {
	return Math.ceil((now + offset) / HALF_HOUR) * HALF_HOUR;
}

export async function seedSpecialty(id: string, name: string, bookable = true): Promise<string> {
	await env.DB.prepare(
		`INSERT OR IGNORE INTO especialidad (id, name, description, schedule_info, bookable, weekdays, opens_minute, closes_minute)
		 VALUES (?, ?, 'Prueba', 'Lun–Sáb', ?, 63, 0, 1440)`,
	)
		.bind(id, name, bookable ? 1 : 0)
		.run();
	return id;
}

export async function createRoom(): Promise<string> {
	const id = `con-${crypto.randomUUID()}`;
	await env.DB.prepare("INSERT INTO consultorio (id, name, location) VALUES (?, ?, 'Pabellón de prueba')").bind(id, id).run();
	return id;
}

export interface TestDoctor extends TestUser {
	specialtyId: string;
	roomId: string;
}

export async function createDoctor(options: { specialtyId?: string; status?: "active" | "suspended" | "inactive" } = {}): Promise<TestDoctor> {
	await seedCatalogs();
	const user = await createTestUser({ role: "doctor", status: options.status });
	const specialtyId = options.specialtyId ?? "esp-medicina";
	if (specialtyId !== "esp-medicina") {
		await env.DB.prepare("UPDATE medico SET especialidad_id = ? WHERE usuario_id = ?").bind(specialtyId, user.id).run();
	}
	return { ...user, specialtyId, roomId: await createRoom() };
}

export async function createStudent(): Promise<TestUser & { cookie: string }> {
	const user = await createTestUser({ role: "student" });
	return { ...user, cookie: await loginAs(user) };
}

export async function createAdmin(): Promise<TestUser & { cookie: string }> {
	const user = await createTestUser({ role: "admin" });
	return { ...user, cookie: await loginAs(user) };
}

export interface TemplateOptions {
	weekdays?: number;
	startMinute?: number;
	endMinute?: number;
	validFrom?: string;
	validTo?: string;
	roomId?: string;
	/** Dada de baja: no participa en los cruces. */
	deactivated?: boolean;
}

export async function insertTemplate(doctor: TestDoctor, options: TemplateOptions = {}): Promise<string> {
	const id = crypto.randomUUID();
	const startMinute = options.startMinute ?? 480;
	const now = Date.now();
	await env.DB.prepare(
		`INSERT INTO horario_atencion (id, medico_id, consultorio_id, weekdays, shift, start_minute, end_minute,
			valid_from_at, valid_to_at, generated_until_at, version, created_at, created_by, updated_at, deactivated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
	)
		.bind(
			id,
			doctor.id,
			options.roomId ?? doctor.roomId,
			options.weekdays ?? 63,
			startMinute < 780 ? "morning" : "afternoon",
			startMinute,
			options.endMinute ?? 720,
			limaToUtc(options.validFrom ?? "2026-01-01", 0),
			limaToUtc(options.validTo ?? "2030-01-01", 0),
			now,
			now,
			doctor.id,
			now,
			options.deactivated ? now : null,
		)
		.run();
	return id;
}

/** Bloque de 30 minutos en un instante dado (crea su plantilla vacía si no se indica). */
export async function insertBlock(
	doctor: TestDoctor,
	startsAt: number,
	options: { scheduleId?: string; status?: "open" | "closed"; retired?: boolean } = {},
): Promise<string> {
	// Plantilla "de apoyo" dada de baja: no interfiere con los cruces ni con el cron.
	const scheduleId = options.scheduleId ?? (await insertTemplate(doctor, { deactivated: true }));
	const id = crypto.randomUUID();
	await env.DB.prepare(
		`INSERT INTO bloque_horario (id, horario_id, medico_id, consultorio_id, starts_at, ends_at, status, retired_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
	)
		.bind(id, scheduleId, doctor.id, doctor.roomId, startsAt, startsAt + HALF_HOUR, options.status ?? "open", options.retired ? Date.now() : null)
		.run();
	return id;
}

export interface AppointmentOptions {
	status?: "scheduled" | "attended" | "cancelled" | "no_show" | "reschedule_required";
	reason?: string | null;
	updatedAt?: number;
	cancelledAt?: number;
	cancelCounts?: boolean;
}

let codeCounter = 0;

/** Inserta una cita directamente sobre un bloque existente. */
export async function insertAppointment(studentId: string, blockId: string, options: AppointmentOptions = {}): Promise<string> {
	const id = crypto.randomUUID();
	const status = options.status ?? "scheduled";
	const now = Date.now();
	const cancelled = status === "cancelled";
	codeCounter += 1;
	await env.DB.prepare(
		`INSERT INTO cita (id, code, estudiante_id, medico_id, especialidad_id, bloque_id, consultorio_id, starts_at, ends_at,
			status, reason, rules_accepted_at, rescheduled, dbu_reason, cancelled_at, cancelled_by, cancel_reason, cancel_late,
			cancel_counts, version, created_at, updated_at)
		 SELECT ?1, ?2, ?3, b.medico_id, m.especialidad_id, b.id, b.consultorio_id, b.starts_at, b.ends_at,
			?4, ?5, ?6, 0, ?7, ?8, ?9, ?10, ?11, ?12, 1, ?6, ?13
		 FROM bloque_horario b JOIN medico m ON m.usuario_id = b.medico_id WHERE b.id = ?14`,
	)
		.bind(
			id,
			`C-1999-${String(codeCounter).padStart(5, "0")}-${id.slice(0, 4)}`,
			studentId,
			status,
			options.reason ?? null,
			now,
			status === "reschedule_required" ? "Motivo de la DBU" : null,
			cancelled ? (options.cancelledAt ?? now) : null,
			cancelled ? studentId : null,
			cancelled ? "Motivo de prueba" : null,
			cancelled ? 0 : null,
			cancelled ? (options.cancelCounts === false ? 0 : 1) : null,
			options.updatedAt ?? now,
			blockId,
		)
		.run();
	return id;
}

export async function insertPenalty(
	studentId: string,
	options: { status?: "active" | "completed" | "revoked"; startsAt?: number; endsAt?: number; reason?: string } = {},
): Promise<string> {
	const id = crypto.randomUUID();
	const now = Date.now();
	const startsAt = options.startsAt ?? now - DAY;
	const status = options.status ?? "active";
	// Una penalidad revocada exige autor, fecha y motivo (triggers de la feature 004).
	const revoked = status === "revoked";
	await env.DB.prepare(
		`INSERT INTO penalidad (id, estudiante_id, reason, status, days, starts_at, ends_at, created_at, revoked_at, revoked_by, revoke_reason)
		 VALUES (?, ?, ?, ?, 30, ?, ?, ?, ?, ?, ?)`,
	)
		.bind(
			id,
			studentId,
			options.reason ?? "2 inasistencias injustificadas",
			status,
			startsAt,
			options.endsAt ?? startsAt + 30 * DAY,
			now,
			revoked ? now : null,
			revoked ? studentId : null,
			revoked ? "Motivo ficticio de prueba" : null,
		)
		.run();
	return id;
}

export async function row<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | null> {
	return env.DB.prepare(sql)
		.bind(...params)
		.first<T>();
}

/** POST /me/appointments con aceptación del reglamento. */
export function book(cookie: string, blockId: string, extra: Record<string, unknown> = {}): Promise<Response> {
	return apiFetch("/me/appointments", { method: "POST", cookie, body: { blockId, acceptRules: true, ...extra } });
}
