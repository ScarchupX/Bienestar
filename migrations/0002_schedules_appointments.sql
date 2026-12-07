CREATE TABLE `bloque_horario` (
	`id` text PRIMARY KEY NOT NULL,
	`horario_id` text NOT NULL,
	`medico_id` text NOT NULL,
	`consultorio_id` text NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`cierre_id` text,
	`retired_at` integer,
	FOREIGN KEY (`horario_id`) REFERENCES `horario_atencion`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`medico_id`) REFERENCES `medico`(`usuario_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`consultorio_id`) REFERENCES `consultorio`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cierre_id`) REFERENCES `cierre_horario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "bloque_status_check" CHECK("bloque_horario"."status" IN ('open','closed')),
	CONSTRAINT "bloque_duration_check" CHECK("bloque_horario"."ends_at" = "bloque_horario"."starts_at" + 1800000)
);
--> statement-breakpoint
CREATE INDEX `bloque_medico_starts_idx` ON `bloque_horario` (`medico_id`,`starts_at`);--> statement-breakpoint
CREATE INDEX `bloque_horario_idx` ON `bloque_horario` (`horario_id`,`starts_at`);--> statement-breakpoint
CREATE TABLE `cierre_horario` (
	`id` text PRIMARY KEY NOT NULL,
	`medico_id` text,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`reason` text NOT NULL,
	`created_at` integer NOT NULL,
	`created_by` text NOT NULL,
	`reopened_at` integer,
	FOREIGN KEY (`medico_id`) REFERENCES `medico`(`usuario_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "cierre_range_check" CHECK("cierre_horario"."starts_at" < "cierre_horario"."ends_at"),
	CONSTRAINT "cierre_reason_check" CHECK(length("cierre_horario"."reason") BETWEEN 5 AND 200)
);
--> statement-breakpoint
CREATE INDEX `cierre_ends_idx` ON `cierre_horario` (`ends_at`);--> statement-breakpoint
CREATE TABLE `cita` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`estudiante_id` text NOT NULL,
	`medico_id` text NOT NULL,
	`especialidad_id` text NOT NULL,
	`bloque_id` text NOT NULL,
	`consultorio_id` text NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`status` text NOT NULL,
	`reason` text,
	`rules_accepted_at` integer NOT NULL,
	`rescheduled` integer DEFAULT 0 NOT NULL,
	`dbu_reason` text,
	`cancelled_at` integer,
	`cancelled_by` text,
	`cancel_reason` text,
	`cancel_late` integer,
	`cancel_counts` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`estudiante_id`) REFERENCES `estudiante`(`usuario_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`medico_id`) REFERENCES `medico`(`usuario_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`especialidad_id`) REFERENCES `especialidad`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`bloque_id`) REFERENCES `bloque_horario`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`consultorio_id`) REFERENCES `consultorio`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cancelled_by`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "cita_status_check" CHECK("cita"."status" IN ('scheduled','attended','cancelled','no_show','reschedule_required')),
	CONSTRAINT "cita_reason_check" CHECK("cita"."reason" IS NULL OR length("cita"."reason") <= 300),
	CONSTRAINT "cita_rescheduled_check" CHECK("cita"."rescheduled" IN (0,1)),
	CONSTRAINT "cita_dbu_reason_check" CHECK("cita"."status" <> 'reschedule_required' OR "cita"."dbu_reason" IS NOT NULL),
	CONSTRAINT "cita_cancellation_check" CHECK("cita"."status" <> 'cancelled' OR ("cita"."cancelled_at" IS NOT NULL AND "cita"."cancelled_by" IS NOT NULL AND "cita"."cancel_reason" IS NOT NULL AND length("cita"."cancel_reason") BETWEEN 5 AND 300 AND "cita"."cancel_late" IS NOT NULL AND "cita"."cancel_late" IN (0,1) AND "cita"."cancel_counts" IS NOT NULL AND "cita"."cancel_counts" IN (0,1)))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cita_code_unique` ON `cita` (`code`);--> statement-breakpoint
CREATE INDEX `cita_estudiante_starts_idx` ON `cita` (`estudiante_id`,`starts_at`);--> statement-breakpoint
CREATE INDEX `cita_medico_starts_idx` ON `cita` (`medico_id`,`starts_at`);--> statement-breakpoint
CREATE INDEX `cita_bloque_idx` ON `cita` (`bloque_id`);--> statement-breakpoint
CREATE TABLE `consultorio` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`location` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `consultorio_name_unique` ON `consultorio` (`name`);--> statement-breakpoint
CREATE TABLE `contador_cita` (
	`year` integer PRIMARY KEY NOT NULL,
	`last_number` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `guardia_operacion` (
	`ok` integer NOT NULL,
	CONSTRAINT "guardia_ok_check" CHECK("guardia_operacion"."ok" = 1)
);
--> statement-breakpoint
CREATE TABLE `historial_cambio_cita` (
	`id` text PRIMARY KEY NOT NULL,
	`cita_id` text NOT NULL,
	`type` text NOT NULL,
	`occurred_at` integer NOT NULL,
	`actor_id` text NOT NULL,
	`from_starts_at` integer,
	`to_starts_at` integer,
	`from_medico_id` text,
	`to_medico_id` text,
	`late` integer DEFAULT 0 NOT NULL,
	`detail` text,
	FOREIGN KEY (`cita_id`) REFERENCES `cita`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "historial_type_check" CHECK("historial_cambio_cita"."type" IN ('booked','rescheduled','cancelled','reschedule_required')),
	CONSTRAINT "historial_late_check" CHECK("historial_cambio_cita"."late" IN (0,1))
);
--> statement-breakpoint
CREATE INDEX `historial_cita_idx` ON `historial_cambio_cita` (`cita_id`,`occurred_at`);--> statement-breakpoint
CREATE TABLE `horario_atencion` (
	`id` text PRIMARY KEY NOT NULL,
	`medico_id` text NOT NULL,
	`consultorio_id` text NOT NULL,
	`weekdays` integer NOT NULL,
	`shift` text NOT NULL,
	`start_minute` integer NOT NULL,
	`end_minute` integer NOT NULL,
	`valid_from_at` integer NOT NULL,
	`valid_to_at` integer NOT NULL,
	`generated_until_at` integer NOT NULL,
	`deactivated_at` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`created_by` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`medico_id`) REFERENCES `medico`(`usuario_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`consultorio_id`) REFERENCES `consultorio`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "horario_weekdays_check" CHECK("horario_atencion"."weekdays" BETWEEN 1 AND 63),
	CONSTRAINT "horario_shift_check" CHECK(("horario_atencion"."shift" = 'morning' AND "horario_atencion"."end_minute" <= 780) OR ("horario_atencion"."shift" = 'afternoon' AND "horario_atencion"."start_minute" >= 780)),
	CONSTRAINT "horario_minutes_check" CHECK("horario_atencion"."start_minute" >= 0 AND "horario_atencion"."end_minute" <= 1440 AND "horario_atencion"."start_minute" < "horario_atencion"."end_minute" AND "horario_atencion"."start_minute" % 30 = 0 AND "horario_atencion"."end_minute" % 30 = 0),
	CONSTRAINT "horario_validity_check" CHECK("horario_atencion"."valid_from_at" < "horario_atencion"."valid_to_at")
);
--> statement-breakpoint
CREATE INDEX `horario_medico_idx` ON `horario_atencion` (`medico_id`);--> statement-breakpoint
CREATE TABLE `penalidad` (
	`id` text PRIMARY KEY NOT NULL,
	`estudiante_id` text NOT NULL,
	`reason` text NOT NULL,
	`status` text NOT NULL,
	`days` integer NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`estudiante_id`) REFERENCES `estudiante`(`usuario_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "penalidad_status_check" CHECK("penalidad"."status" IN ('active','completed','revoked')),
	CONSTRAINT "penalidad_range_check" CHECK("penalidad"."starts_at" < "penalidad"."ends_at")
);
--> statement-breakpoint
CREATE INDEX `penalidad_estudiante_idx` ON `penalidad` (`estudiante_id`,`status`);--> statement-breakpoint
ALTER TABLE `especialidad` ADD `weekdays` integer DEFAULT 0 NOT NULL CHECK (`weekdays` BETWEEN 0 AND 127);--> statement-breakpoint
ALTER TABLE `especialidad` ADD `opens_minute` integer DEFAULT 0 NOT NULL CHECK (`opens_minute` BETWEEN 0 AND 1440);--> statement-breakpoint
ALTER TABLE `especialidad` ADD `closes_minute` integer DEFAULT 0 NOT NULL CHECK (`closes_minute` BETWEEN 0 AND 1440);