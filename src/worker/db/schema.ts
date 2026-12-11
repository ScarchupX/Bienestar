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
	unique,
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
		/** Feature 003: sin CHECK para no recrear la tabla en la migración. */
		arrivedAt: integer("arrived_at"),
		arrivalLate: integer("arrival_late").notNull().default(0),
		noShowAt: integer("no_show_at"),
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
		// Feature 004. Sin CHECK para no recrear la tabla: la regla de revocación va en triggers.
		revokedAt: integer("revoked_at"),
		revokedBy: text("revoked_by").references(() => usuario.id),
		revokeReason: text("revoke_reason"),
		firstCitaId: text("first_cita_id").references(() => cita.id),
		secondCitaId: text("second_cita_id").references(() => cita.id),
		completedAt: integer("completed_at"),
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

/* Feature 003: atención, historial clínico y recetas (data-model.md). */

export const historialClinico = sqliteTable("historial_clinico", {
	estudianteId: text("estudiante_id")
		.primaryKey()
		.references(() => estudiante.usuarioId),
	number: text("number").notNull().unique(),
	createdAt: integer("created_at").notNull(),
});

export const antecedente = sqliteTable(
	"antecedente",
	{
		estudianteId: text("estudiante_id")
			.primaryKey()
			.references(() => historialClinico.estudianteId),
		bloodType: text("blood_type"),
		allergies: text("allergies"),
		clinicalRisk: text("clinical_risk"),
		riskNote: text("risk_note"),
		vaccination: text("vaccination"),
		vaccinationNote: text("vaccination_note"),
		version: integer("version").notNull().default(1),
		updatedAt: integer("updated_at"),
		updatedBy: text("updated_by").references(() => usuario.id),
	},
	(t) => [
		check("antecedente_blood_check", sql`${t.bloodType} IS NULL OR ${t.bloodType} IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')`),
		check("antecedente_risk_check", sql`${t.clinicalRisk} IS NULL OR ${t.clinicalRisk} IN ('low','moderate','high')`),
		check("antecedente_vaccination_check", sql`${t.vaccination} IS NULL OR ${t.vaccination} IN ('complete','incomplete')`),
		check(
			"antecedente_length_check",
			sql`length(coalesce(${t.allergies}, '')) <= 500 AND length(coalesce(${t.riskNote}, '')) <= 200 AND length(coalesce(${t.vaccinationNote}, '')) <= 200`,
		),
	],
);

export const consulta = sqliteTable(
	"consulta",
	{
		id: text("id").primaryKey(),
		citaId: text("cita_id")
			.notNull()
			.unique()
			.references(() => cita.id),
		estudianteId: text("estudiante_id")
			.notNull()
			.references(() => estudiante.usuarioId),
		medicoId: text("medico_id")
			.notNull()
			.references(() => medico.usuarioId),
		appointmentStartsAt: integer("appointment_starts_at").notNull(),
		registeredAt: integer("registered_at").notNull(),
		lateRecord: integer("late_record").notNull(),
		symptoms: text("symptoms").notNull(),
		physicalExam: text("physical_exam"),
		observations: text("observations").notNull(),
	},
	(t) => [
		check("consulta_late_check", sql`${t.lateRecord} IN (0,1)`),
		check(
			"consulta_text_check",
			sql`length(${t.symptoms}) BETWEEN 1 AND 2000 AND length(${t.observations}) BETWEEN 1 AND 2000 AND length(coalesce(${t.physicalExam}, '')) <= 2000`,
		),
		index("consulta_estudiante_idx").on(t.estudianteId, t.appointmentStartsAt),
		index("consulta_medico_idx").on(t.medicoId, t.estudianteId),
	],
);

const consultaRef = () =>
	text("consulta_id")
		.notNull()
		.references(() => consulta.id);

export const signosVitales = sqliteTable(
	"signos_vitales",
	{
		consultaId: consultaRef().primaryKey(),
		bpSystolic: integer("bp_systolic"),
		bpDiastolic: integer("bp_diastolic"),
		heartRate: integer("heart_rate"),
		respiratoryRate: integer("respiratory_rate"),
		temperatureTenths: integer("temperature_tenths"),
		oxygenSaturation: integer("oxygen_saturation"),
		weightTenths: integer("weight_tenths"),
		heightCm: integer("height_cm"),
	},
	(t) => [
		check(
			"signos_ranges_check",
			sql`coalesce(${t.bpSystolic} BETWEEN 60 AND 250, 1) AND coalesce(${t.bpDiastolic} BETWEEN 30 AND 150, 1)
				AND coalesce(${t.heartRate} BETWEEN 30 AND 220, 1) AND coalesce(${t.respiratoryRate} BETWEEN 5 AND 60, 1)
				AND coalesce(${t.temperatureTenths} BETWEEN 340 AND 430, 1) AND coalesce(${t.oxygenSaturation} BETWEEN 50 AND 100, 1)
				AND coalesce(${t.weightTenths} BETWEEN 200 AND 3000, 1) AND coalesce(${t.heightCm} BETWEEN 100 AND 230, 1)`,
		),
		check(
			"signos_pressure_check",
			sql`(${t.bpSystolic} IS NULL) = (${t.bpDiastolic} IS NULL) AND coalesce(${t.bpSystolic} > ${t.bpDiastolic}, 1)`,
		),
	],
);

export const codigoCie10 = sqliteTable("codigo_cie10", {
	code: text("code").primaryKey(),
	description: text("description").notNull(),
	searchText: text("search_text").notNull(),
});

export const diagnostico = sqliteTable(
	"diagnostico",
	{
		consultaId: consultaRef(),
		rank: text("rank").notNull(),
		code: text("code")
			.notNull()
			.references(() => codigoCie10.code),
		description: text("description").notNull(),
		type: text("type").notNull(),
	},
	(t) => [
		primaryKey({ columns: [t.consultaId, t.rank] }),
		unique("diagnostico_code_unique").on(t.consultaId, t.code),
		check("diagnostico_rank_check", sql`${t.rank} IN ('primary','secondary')`),
		check("diagnostico_type_check", sql`${t.type} IN ('presumptive','definitive')`),
	],
);

export const tratamiento = sqliteTable(
	"tratamiento",
	{
		consultaId: consultaRef().primaryKey(),
		instructions: text("instructions"),
		durationDays: integer("duration_days"),
	},
	(t) => [
		check(
			"tratamiento_check",
			sql`length(coalesce(${t.instructions}, '')) <= 2000 AND coalesce(${t.durationDays} BETWEEN 1 AND 365, 1)`,
		),
	],
);

export const medicamento = sqliteTable(
	"medicamento",
	{
		id: text("id").primaryKey(),
		code: text("code").notNull().unique(),
		name: text("name").notNull(),
		presentation: text("presentation").notNull(),
		stock: integer("stock").notNull(),
		minStock: integer("min_stock").notNull(),
		lot: text("lot").notNull(),
		/** Instante en que deja de ser válido. */
		expiresAt: integer("expires_at").notNull(),
		/** Feature 004: control de edición concurrente del catálogo. */
		version: integer("version").notNull().default(1),
	},
	(t) => [check("medicamento_stock_check", sql`${t.stock} >= 0 AND ${t.minStock} >= 0`)],
);

export const receta = sqliteTable(
	"receta",
	{
		id: text("id").primaryKey(),
		code: text("code").notNull().unique(),
		consultaId: consultaRef(),
		estudianteId: text("estudiante_id")
			.notNull()
			.references(() => estudiante.usuarioId),
		medicoId: text("medico_id")
			.notNull()
			.references(() => medico.usuarioId),
		kind: text("kind").notNull(),
		requestId: text("request_id").unique(),
		issuedAt: integer("issued_at").notNull(),
		annulledAt: integer("annulled_at"),
		annulReason: text("annul_reason"),
	},
	(t) => [
		check("receta_kind_check", sql`${t.kind} IN ('primary','complementary')`),
		check(
			"receta_annul_check",
			sql`(${t.annulledAt} IS NULL) = (${t.annulReason} IS NULL) AND coalesce(length(${t.annulReason}) BETWEEN 5 AND 200, 1)`,
		),
		index("receta_estudiante_idx").on(t.estudianteId, t.issuedAt),
		index("receta_consulta_idx").on(t.consultaId),
	],
);

export const detalleReceta = sqliteTable(
	"detalle_receta",
	{
		recetaId: text("receta_id")
			.notNull()
			.references(() => receta.id),
		position: integer("position").notNull(),
		medicamentoId: text("medicamento_id")
			.notNull()
			.references(() => medicamento.id),
		medicationName: text("medication_name").notNull(),
		presentation: text("presentation").notNull(),
		dose: text("dose").notNull(),
		frequency: text("frequency").notNull(),
		duration: text("duration").notNull(),
		quantity: integer("quantity").notNull(),
	},
	(t) => [
		primaryKey({ columns: [t.recetaId, t.position] }),
		unique("detalle_medicamento_unique").on(t.recetaId, t.medicamentoId),
		check("detalle_position_check", sql`${t.position} BETWEEN 1 AND 10`),
		check(
			"detalle_text_check",
			sql`length(${t.dose}) BETWEEN 1 AND 100 AND length(${t.frequency}) BETWEEN 1 AND 100 AND length(${t.duration}) BETWEEN 1 AND 100`,
		),
		check("detalle_quantity_check", sql`${t.quantity} BETWEEN 1 AND 999`),
	],
);

export const descansoMedico = sqliteTable(
	"descanso_medico",
	{
		id: text("id").primaryKey(),
		code: text("code").notNull().unique(),
		consultaId: consultaRef().unique(),
		startsAt: integer("starts_at").notNull(),
		endsAt: integer("ends_at").notNull(),
		issuedAt: integer("issued_at").notNull(),
	},
	(t) => [check("descanso_duration_check", sql`${t.endsAt} = ${t.startsAt} + 86400000`)],
);

export const adenda = sqliteTable(
	"adenda",
	{
		id: text("id").primaryKey(),
		consultaId: consultaRef(),
		medicoId: text("medico_id")
			.notNull()
			.references(() => medico.usuarioId),
		kind: text("kind").notNull(),
		text: text("text").notNull(),
		createdAt: integer("created_at").notNull(),
	},
	(t) => [
		check("adenda_kind_check", sql`${t.kind} IN ('manual','prescription_issued','prescription_annulled')`),
		check("adenda_text_check", sql`length(${t.text}) BETWEEN 5 AND 1000`),
		index("adenda_consulta_idx").on(t.consultaId, t.createdAt),
	],
);

export const borradorConsulta = sqliteTable(
	"borrador_consulta",
	{
		citaId: text("cita_id")
			.primaryKey()
			.references(() => cita.id),
		medicoId: text("medico_id")
			.notNull()
			.references(() => medico.usuarioId),
		content: text("content").notNull(),
		version: integer("version").notNull(),
		editorId: text("editor_id").notNull(),
		updatedAt: integer("updated_at").notNull(),
	},
	(t) => [check("borrador_version_check", sql`${t.version} >= 1`)],
);

export const contadorClinico = sqliteTable(
	"contador_clinico",
	{
		kind: text("kind").notNull(),
		year: integer("year").notNull(),
		lastNumber: integer("last_number").notNull(),
	},
	(t) => [primaryKey({ columns: [t.kind, t.year] }), check("contador_clinico_kind_check", sql`${t.kind} IN ('HC','R','DM')`)],
);

export const auditoriaClinica = sqliteTable(
	"auditoria_clinica",
	{
		id: text("id").primaryKey(),
		occurredAt: integer("occurred_at").notNull(),
		actorId: text("actor_id")
			.notNull()
			.references(() => usuario.id),
		action: text("action").notNull(),
		/** Sin FK: nulo si no se conoce. */
		estudianteId: text("estudiante_id"),
		resourceType: text("resource_type").notNull(),
		resourceId: text("resource_id"),
		field: text("field"),
		oldValue: text("old_value"),
		newValue: text("new_value"),
	},
	(t) => [
		check(
			"auditoria_action_check",
			sql`${t.action} IN ('arrival_marked','arrival_undone','arrival_removed','no_show_marked','no_show_undone','consultation_saved','prescription_issued','prescription_annulled','certificate_issued','antecedent_changed','addendum_added','viewed','denied')`,
		),
		check(
			"auditoria_resource_check",
			sql`${t.resourceType} IN ('appointment','record','consultation','prescription','certificate','antecedent','patients','catalog')`,
		),
		index("auditoria_estudiante_idx").on(t.estudianteId, t.occurredAt),
		index("auditoria_actor_idx").on(t.actorId, t.occurredAt),
	],
);

/* Feature 004: gestión de la DBU (specs/004-dbu-management/data-model.md). */

export const controlInasistencia = sqliteTable(
	"control_inasistencia",
	{
		id: integer("id").primaryKey(),
		/** Solo generan inasistencia las citas que empiezan desde este instante (FR-001). */
		enabledAt: integer("enabled_at").notNull(),
	},
	(t) => [check("control_inasistencia_id_check", sql`${t.id} = 1`)],
);

export const inasistencia = sqliteTable(
	"inasistencia",
	{
		citaId: text("cita_id")
			.primaryKey()
			.references(() => cita.id),
		estudianteId: text("estudiante_id")
			.notNull()
			.references(() => estudiante.usuarioId),
		cycle: text("cycle").notNull(),
		origin: text("origin", { enum: ["doctor", "system"] }).notNull(),
		state: text("state", { enum: ["pending", "countable", "justified", "forgiven", "undone"] }).notNull(),
		penalidadId: text("penalidad_id").references(() => penalidad.id),
		markedAt: integer("marked_at").notNull(),
		confirmedAt: integer("confirmed_at"),
		confirmedBy: text("confirmed_by").references(() => usuario.id),
		resolvedAt: integer("resolved_at"),
		resolvedBy: text("resolved_by").references(() => usuario.id),
		note: text("note"),
	},
	(t) => [
		check("inasistencia_cycle_check", sql`${t.cycle} GLOB '[0-9][0-9][0-9][0-9]-[12]'`),
		check("inasistencia_origin_check", sql`${t.origin} IN ('doctor','system')`),
		check("inasistencia_state_check", sql`${t.state} IN ('pending','countable','justified','forgiven','undone')`),
		index("inasistencia_estudiante_idx").on(t.estudianteId, t.cycle, t.state),
	],
);

export const notificacion = sqliteTable(
	"notificacion",
	{
		id: text("id").primaryKey(),
		usuarioId: text("usuario_id")
			.notNull()
			.references(() => usuario.id),
		type: text("type").notNull(),
		data: text("data").notNull(),
		dedupeKey: text("dedupe_key").unique(),
		createdAt: integer("created_at").notNull(),
		readAt: integer("read_at"),
	},
	(t) => [
		check(
			"notificacion_type_check",
			sql`${t.type} IN ('appointment_booked','appointment_cancelled','appointment_rescheduled','reschedule_required','appointment_reminder','penalty','penalty_revoked','email_failed')`,
		),
		index("notificacion_usuario_idx").on(t.usuarioId, t.createdAt),
	],
);

export const notificacionSalida = sqliteTable(
	"notificacion_salida",
	{
		notificacionId: text("notificacion_id")
			.primaryKey()
			.references(() => notificacion.id),
		status: text("status").notNull(),
		toEmail: text("to_email"),
		subject: text("subject"),
		bodyText: text("body_text"),
		error: text("error"),
		processedAt: integer("processed_at"),
	},
	(t) => [
		check("notificacion_salida_status_check", sql`${t.status} IN ('pending','sending','sent','simulated','failed')`),
		index("notificacion_salida_status_idx").on(t.status),
	],
);

export const loteMedicamento = sqliteTable(
	"lote_medicamento",
	{
		id: text("id").primaryKey(),
		medicamentoId: text("medicamento_id")
			.notNull()
			.references(() => medicamento.id),
		number: text("number").notNull(),
		quantity: integer("quantity").notNull(),
		expiresAt: integer("expires_at").notNull(),
		createdAt: integer("created_at").notNull(),
	},
	(t) => [unique("lote_numero_unique").on(t.medicamentoId, t.number), check("lote_quantity_check", sql`${t.quantity} >= 0`)],
);

export const dispensacion = sqliteTable(
	"dispensacion",
	{
		id: text("id").primaryKey(),
		recetaId: text("receta_id")
			.notNull()
			.references(() => receta.id),
		requestId: text("request_id").notNull().unique(),
		actorId: text("actor_id")
			.notNull()
			.references(() => usuario.id),
		createdAt: integer("created_at").notNull(),
	},
	(t) => [index("dispensacion_receta_idx").on(t.recetaId)],
);

export const movimientoInventario = sqliteTable(
	"movimiento_inventario",
	{
		id: text("id").primaryKey(),
		medicamentoId: text("medicamento_id")
			.notNull()
			.references(() => medicamento.id),
		loteId: text("lote_id")
			.notNull()
			.references(() => loteMedicamento.id),
		type: text("type", { enum: ["in", "dispense", "writeoff"] }).notNull(),
		quantity: integer("quantity").notNull(),
		balance: integer("balance").notNull(),
		dispensacionId: text("dispensacion_id").references(() => dispensacion.id),
		itemPosition: integer("item_position"),
		reason: text("reason"),
		requestId: text("request_id").unique(),
		actorId: text("actor_id").references(() => usuario.id),
		createdAt: integer("created_at").notNull(),
	},
	(t) => [
		check(
			"movimiento_quantity_check",
			sql`(${t.type} = 'in' AND ${t.quantity} > 0) OR (${t.type} IN ('dispense','writeoff') AND ${t.quantity} < 0)`,
		),
		check("movimiento_balance_check", sql`${t.balance} >= 0`),
		check("movimiento_reason_check", sql`${t.type} <> 'writeoff' OR ${t.reason} IS NOT NULL`),
		check(
			"movimiento_dispense_check",
			sql`(${t.type} = 'dispense') = (${t.dispensacionId} IS NOT NULL) AND (${t.type} = 'dispense') = (${t.itemPosition} IS NOT NULL)`,
		),
		index("movimiento_medicamento_idx").on(t.medicamentoId, t.createdAt),
		index("movimiento_dispensacion_idx").on(t.dispensacionId),
	],
);

/** Preguntas al asistente por estudiante y día de Lima. No guarda texto (feature 005, FR-021). */
export const usoAsistente = sqliteTable(
	"uso_asistente",
	{
		usuarioId: text("usuario_id")
			.notNull()
			.references(() => usuario.id),
		day: text("day").notNull(),
		questions: integer("questions").notNull(),
	},
	(t) => [
		primaryKey({ columns: [t.usuarioId, t.day] }),
		check("uso_asistente_questions_check", sql`${t.questions} BETWEEN 0 AND 20`),
	],
);

export type UsuarioRow = typeof usuario.$inferSelect;
