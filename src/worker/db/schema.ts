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

export type UsuarioRow = typeof usuario.$inferSelect;
