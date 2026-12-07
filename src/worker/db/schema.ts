/**
 * Esquema de D1 con Drizzle (data-model.md). Tablas con nombre de entidad del dominio en español;
 * columnas en inglés (constitución II). Fechas en ms UTC (constitución V).
 * Los CHECK que Drizzle no genera y los triggers van en migrations/0001_constraints_and_triggers.sql.
 */
import { sql } from "drizzle-orm";
import {
	type AnySQLiteColumn,
	check,
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
} from "drizzle-orm/sqlite-core";

export const usuario = sqliteTable(
	"usuario",
	{
		id: text("id").primaryKey(),
		email: text("email").notNull().unique(),
		role: text("role", { enum: ["student", "doctor", "admin"] }).notNull(),
		status: text("status", { enum: ["active", "suspended", "inactive"] }).notNull().default("active"),
		statusReason: text("status_reason"),
		statusChangedAt: integer("status_changed_at"),
		firstNames: text("first_names").notNull(),
		lastNames: text("last_names").notNull(),
		dni: text("dni").notNull().unique(),
		phone: text("phone"),
		searchText: text("search_text").notNull(),
		passwordHash: text("password_hash"),
		passwordSalt: text("password_salt"),
		passwordIterations: integer("password_iterations"),
		passwordChangedAt: integer("password_changed_at"),
		activatedAt: integer("activated_at"),
		failedLoginCount: integer("failed_login_count").notNull().default(0),
		lockedUntil: integer("locked_until"),
		version: integer("version").notNull().default(1),
		createdAt: integer("created_at").notNull(),
		createdBy: text("created_by").references((): AnySQLiteColumn => usuario.id),
		updatedAt: integer("updated_at").notNull(),
	},
	(table) => [
		check("usuario_role_check", sql`${table.role} IN ('student','doctor','admin')`),
		check("usuario_status_check", sql`${table.status} IN ('active','suspended','inactive')`),
		check("usuario_email_lower_check", sql`${table.email} = lower(${table.email})`),
		check("usuario_email_domain_check", sql`${table.email} LIKE '%_@unsch.edu.pe'`),
		check("usuario_dni_check", sql`length(${table.dni}) = 8 AND ${table.dni} NOT GLOB '*[^0-9]*'`),
		check(
			"usuario_phone_check",
			sql`${table.phone} IS NULL OR (length(${table.phone}) = 9 AND ${table.phone} GLOB '9*' AND ${table.phone} NOT GLOB '*[^0-9]*')`,
		),
		check("usuario_first_names_check", sql`length(${table.firstNames}) BETWEEN 1 AND 80`),
		check("usuario_last_names_check", sql`length(${table.lastNames}) BETWEEN 1 AND 80`),
		check("usuario_failed_login_check", sql`${table.failedLoginCount} >= 0`),
		index("usuario_role_idx").on(table.role),
	],
);

export const escuelaProfesional = sqliteTable("escuela_profesional", {
	id: text("id").primaryKey(),
	name: text("name").notNull().unique(),
	faculty: text("faculty").notNull(),
});

export const especialidad = sqliteTable(
	"especialidad",
	{
		id: text("id").primaryKey(),
		name: text("name").notNull().unique(),
		description: text("description").notNull(),
		scheduleInfo: text("schedule_info").notNull(),
		bookable: integer("bookable").notNull(),
		// Días y horas de atención en hora civil de Lima (feature 002). Sus CHECK van en la migración,
		// para añadirlas sin recrear la tabla.
		weekdays: integer("weekdays").notNull().default(0),
		opensMinute: integer("opens_minute").notNull().default(0),
		closesMinute: integer("closes_minute").notNull().default(0),
	},
	(table) => [check("especialidad_bookable_check", sql`${table.bookable} IN (0,1)`)],
);

export const estudiante = sqliteTable(
	"estudiante",
	{
		usuarioId: text("usuario_id")
			.primaryKey()
			.references(() => usuario.id),
		studentCode: text("student_code").notNull().unique(),
		escuelaProfesionalId: text("escuela_profesional_id")
			.notNull()
			.references(() => escuelaProfesional.id),
	},
	(table) => [
		check(
			"estudiante_code_check",
			sql`length(${table.studentCode}) = 8 AND ${table.studentCode} NOT GLOB '*[^0-9]*'`,
		),
	],
);

export const medico = sqliteTable(
	"medico",
	{
		usuarioId: text("usuario_id")
			.primaryKey()
			.references(() => usuario.id),
		cmp: text("cmp").notNull().unique(),
		especialidadId: text("especialidad_id")
			.notNull()
			.references(() => especialidad.id),
	},
	(table) => [
		check("medico_cmp_check", sql`length(${table.cmp}) BETWEEN 4 AND 6 AND ${table.cmp} NOT GLOB '*[^0-9]*'`),
		index("medico_especialidad_idx").on(table.especialidadId),
	],
);

export const administrador = sqliteTable(
	"administrador",
	{
		usuarioId: text("usuario_id")
			.primaryKey()
			.references(() => usuario.id),
		position: text("position").notNull(),
	},
	(table) => [check("administrador_position_check", sql`length(${table.position}) BETWEEN 2 AND 80`)],
);

export const sesion = sqliteTable(
	"sesion",
	{
		id: text("id").primaryKey(),
		usuarioId: text("usuario_id")
			.notNull()
			.references(() => usuario.id),
		tokenHash: text("token_hash").notNull().unique(),
		createdAt: integer("created_at").notNull(),
		lastActivityAt: integer("last_activity_at").notNull(),
		expiresAt: integer("expires_at").notNull(),
		revokedAt: integer("revoked_at"),
		revokedReason: text("revoked_reason", {
			enum: ["logout", "password_changed", "password_reset", "account_suspended", "account_inactive"],
		}),
	},
	(table) => [
		check(
			"sesion_revoked_reason_check",
			sql`${table.revokedReason} IS NULL OR ${table.revokedReason} IN ('logout','password_changed','password_reset','account_suspended','account_inactive')`,
		),
		index("sesion_usuario_idx").on(table.usuarioId),
	],
);

export const enlaceAcceso = sqliteTable(
	"enlace_acceso",
	{
		id: text("id").primaryKey(),
		usuarioId: text("usuario_id")
			.notNull()
			.references(() => usuario.id),
		type: text("type", { enum: ["activation", "reset"] }).notNull(),
		tokenHash: text("token_hash").notNull().unique(),
		createdAt: integer("created_at").notNull(),
		expiresAt: integer("expires_at").notNull(),
		usedAt: integer("used_at"),
		supersededAt: integer("superseded_at"),
		createdBy: text("created_by").references(() => usuario.id),
	},
	(table) => [
		check("enlace_acceso_type_check", sql`${table.type} IN ('activation','reset')`),
		index("enlace_acceso_usuario_idx").on(table.usuarioId, table.type, table.createdAt),
	],
);

export const preferenciaNotificacion = sqliteTable(
	"preferencia_notificacion",
	{
		usuarioId: text("usuario_id")
			.notNull()
			.references(() => usuario.id),
		notificationType: text("notification_type", {
			enum: [
				"appointment_booked",
				"appointment_cancelled",
				"appointment_rescheduled",
				"appointment_reminder",
				"penalty",
			],
		}).notNull(),
		emailEnabled: integer("email_enabled").notNull().default(1),
	},
	(table) => [
		primaryKey({ columns: [table.usuarioId, table.notificationType] }),
		check(
			"preferencia_type_check",
			sql`${table.notificationType} IN ('appointment_booked','appointment_cancelled','appointment_rescheduled','appointment_reminder','penalty')`,
		),
		check("preferencia_email_enabled_check", sql`${table.emailEnabled} IN (0,1)`),
	],
);

export const correoSimulado = sqliteTable(
	"correo_simulado",
	{
		id: text("id").primaryKey(),
		toEmail: text("to_email").notNull(),
		usuarioId: text("usuario_id").references(() => usuario.id),
		subject: text("subject").notNull(),
		bodyText: text("body_text").notNull(),
		containsLink: integer("contains_link").notNull(),
		createdAt: integer("created_at").notNull(),
	},
	(table) => [
		check("correo_contains_link_check", sql`${table.containsLink} IN (0,1)`),
		index("correo_simulado_created_idx").on(table.createdAt),
	],
);

export const eventoSeguridad = sqliteTable(
	"evento_seguridad",
	{
		id: text("id").primaryKey(),
		type: text("type").notNull(),
		occurredAt: integer("occurred_at").notNull(),
		targetUsuarioId: text("target_usuario_id").references(() => usuario.id),
		actorUsuarioId: text("actor_usuario_id").references(() => usuario.id),
		detail: text("detail"),
	},
	(table) => [index("evento_seguridad_target_idx").on(table.targetUsuarioId, table.occurredAt)],
);

// ---------------------------------------------------------------------------------------------
// Feature 002: horarios y citas (specs/002-schedules-appointments/data-model.md). Los índices
// únicos parciales y los triggers van en la migración manual.
// ---------------------------------------------------------------------------------------------

export const consultorio = sqliteTable("consultorio", {
	id: text("id").primaryKey(),
	name: text("name").notNull().unique(),
	location: text("location").notNull(),
});

export const horarioAtencion = sqliteTable(
	"horario_atencion",
	{
		id: text("id").primaryKey(),
		medicoId: text("medico_id")
			.notNull()
			.references(() => medico.usuarioId),
		consultorioId: text("consultorio_id")
			.notNull()
			.references(() => consultorio.id),
		weekdays: integer("weekdays").notNull(),
		shift: text("shift", { enum: ["morning", "afternoon"] }).notNull(),
		startMinute: integer("start_minute").notNull(),
		endMinute: integer("end_minute").notNull(),
		validFromAt: integer("valid_from_at").notNull(),
		validToAt: integer("valid_to_at").notNull(),
		generatedUntilAt: integer("generated_until_at").notNull(),
		deactivatedAt: integer("deactivated_at"),
		version: integer("version").notNull().default(1),
		createdAt: integer("created_at").notNull(),
		createdBy: text("created_by")
			.notNull()
			.references(() => usuario.id),
		updatedAt: integer("updated_at").notNull(),
	},
	(table) => [
		check("horario_weekdays_check", sql`${table.weekdays} BETWEEN 1 AND 63`),
		check(
			"horario_shift_check",
			sql`(${table.shift} = 'morning' AND ${table.endMinute} <= 780) OR (${table.shift} = 'afternoon' AND ${table.startMinute} >= 780)`,
		),
		check(
			"horario_minutes_check",
			sql`${table.startMinute} >= 0 AND ${table.endMinute} <= 1440 AND ${table.startMinute} < ${table.endMinute} AND ${table.startMinute} % 30 = 0 AND ${table.endMinute} % 30 = 0`,
		),
		check("horario_validity_check", sql`${table.validFromAt} < ${table.validToAt}`),
		index("horario_medico_idx").on(table.medicoId),
	],
);

export const cierreHorario = sqliteTable(
	"cierre_horario",
	{
		id: text("id").primaryKey(),
		medicoId: text("medico_id").references(() => medico.usuarioId),
		startsAt: integer("starts_at").notNull(),
		endsAt: integer("ends_at").notNull(),
		reason: text("reason").notNull(),
		createdAt: integer("created_at").notNull(),
		createdBy: text("created_by")
			.notNull()
			.references(() => usuario.id),
		reopenedAt: integer("reopened_at"),
	},
	(table) => [
		check("cierre_range_check", sql`${table.startsAt} < ${table.endsAt}`),
		check("cierre_reason_check", sql`length(${table.reason}) BETWEEN 5 AND 200`),
		index("cierre_ends_idx").on(table.endsAt),
	],
);

export const bloqueHorario = sqliteTable(
	"bloque_horario",
	{
		id: text("id").primaryKey(),
		horarioId: text("horario_id")
			.notNull()
			.references(() => horarioAtencion.id),
		medicoId: text("medico_id")
			.notNull()
			.references(() => medico.usuarioId),
		consultorioId: text("consultorio_id")
			.notNull()
			.references(() => consultorio.id),
		startsAt: integer("starts_at").notNull(),
		endsAt: integer("ends_at").notNull(),
		status: text("status", { enum: ["open", "closed"] }).notNull().default("open"),
		cierreId: text("cierre_id").references(() => cierreHorario.id),
		retiredAt: integer("retired_at"),
	},
	(table) => [
		check("bloque_status_check", sql`${table.status} IN ('open','closed')`),
		check("bloque_duration_check", sql`${table.endsAt} = ${table.startsAt} + 1800000`),
		index("bloque_medico_starts_idx").on(table.medicoId, table.startsAt),
		index("bloque_horario_idx").on(table.horarioId, table.startsAt),
	],
);

export const cita = sqliteTable(
	"cita",
	{
		id: text("id").primaryKey(),
		code: text("code").notNull().unique(),
		estudianteId: text("estudiante_id")
			.notNull()
			.references(() => estudiante.usuarioId),
		medicoId: text("medico_id")
			.notNull()
			.references(() => medico.usuarioId),
		especialidadId: text("especialidad_id")
			.notNull()
			.references(() => especialidad.id),
		bloqueId: text("bloque_id")
			.notNull()
			.references(() => bloqueHorario.id),
		consultorioId: text("consultorio_id")
			.notNull()
			.references(() => consultorio.id),
		startsAt: integer("starts_at").notNull(),
		endsAt: integer("ends_at").notNull(),
		status: text("status", {
			enum: ["scheduled", "attended", "cancelled", "no_show", "reschedule_required"],
		}).notNull(),
		reason: text("reason"),
		rulesAcceptedAt: integer("rules_accepted_at").notNull(),
		rescheduled: integer("rescheduled").notNull().default(0),
		dbuReason: text("dbu_reason"),
		cancelledAt: integer("cancelled_at"),
		cancelledBy: text("cancelled_by").references(() => usuario.id),
		cancelReason: text("cancel_reason"),
		cancelLate: integer("cancel_late"),
		cancelCounts: integer("cancel_counts"),
		version: integer("version").notNull().default(1),
		createdAt: integer("created_at").notNull(),
		updatedAt: integer("updated_at").notNull(),
	},
	(table) => [
		check("cita_status_check", sql`${table.status} IN ('scheduled','attended','cancelled','no_show','reschedule_required')`),
		check("cita_reason_check", sql`${table.reason} IS NULL OR length(${table.reason}) <= 300`),
		check("cita_rescheduled_check", sql`${table.rescheduled} IN (0,1)`),
		check("cita_dbu_reason_check", sql`${table.status} <> 'reschedule_required' OR ${table.dbuReason} IS NOT NULL`),
		check(
			"cita_cancellation_check",
			sql`${table.status} <> 'cancelled' OR (${table.cancelledAt} IS NOT NULL AND ${table.cancelledBy} IS NOT NULL AND ${table.cancelReason} IS NOT NULL AND length(${table.cancelReason}) BETWEEN 5 AND 300 AND ${table.cancelLate} IS NOT NULL AND ${table.cancelLate} IN (0,1) AND ${table.cancelCounts} IS NOT NULL AND ${table.cancelCounts} IN (0,1))`,
		),
		index("cita_estudiante_starts_idx").on(table.estudianteId, table.startsAt),
		index("cita_medico_starts_idx").on(table.medicoId, table.startsAt),
		index("cita_bloque_idx").on(table.bloqueId),
	],
);

export const historialCambioCita = sqliteTable(
	"historial_cambio_cita",
	{
		id: text("id").primaryKey(),
		citaId: text("cita_id")
			.notNull()
			.references(() => cita.id),
		type: text("type", { enum: ["booked", "rescheduled", "cancelled", "reschedule_required"] }).notNull(),
		occurredAt: integer("occurred_at").notNull(),
		actorId: text("actor_id")
			.notNull()
			.references(() => usuario.id),
		fromStartsAt: integer("from_starts_at"),
		toStartsAt: integer("to_starts_at"),
		fromMedicoId: text("from_medico_id"),
		toMedicoId: text("to_medico_id"),
		late: integer("late").notNull().default(0),
		detail: text("detail"),
	},
	(table) => [
		check("historial_type_check", sql`${table.type} IN ('booked','rescheduled','cancelled','reschedule_required')`),
		check("historial_late_check", sql`${table.late} IN (0,1)`),
		index("historial_cita_idx").on(table.citaId, table.occurredAt),
	],
);

export const contadorCita = sqliteTable("contador_cita", {
	year: integer("year").primaryKey(),
	lastNumber: integer("last_number").notNull(),
});

export const penalidad = sqliteTable(
	"penalidad",
	{
		id: text("id").primaryKey(),
		estudianteId: text("estudiante_id")
			.notNull()
			.references(() => estudiante.usuarioId),
		reason: text("reason").notNull(),
		status: text("status", { enum: ["active", "completed", "revoked"] }).notNull(),
		days: integer("days").notNull(),
		startsAt: integer("starts_at").notNull(),
		endsAt: integer("ends_at").notNull(),
		createdAt: integer("created_at").notNull(),
	},
	(table) => [
		check("penalidad_status_check", sql`${table.status} IN ('active','completed','revoked')`),
		check("penalidad_range_check", sql`${table.startsAt} < ${table.endsAt}`),
		index("penalidad_estudiante_idx").on(table.estudianteId, table.status),
	],
);

/** Guarda de operaciones confirmadas: insertar 0 aborta el batch completo (research R6). */
export const guardiaOperacion = sqliteTable(
	"guardia_operacion",
	{ ok: integer("ok").notNull() },
	(table) => [check("guardia_ok_check", sql`${table.ok} = 1`)],
);

export type UsuarioRow = typeof usuario.$inferSelect;
