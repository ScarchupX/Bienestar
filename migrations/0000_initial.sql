CREATE TABLE `administrador` (
	`usuario_id` text PRIMARY KEY NOT NULL,
	`position` text NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "administrador_position_check" CHECK(length("administrador"."position") BETWEEN 2 AND 80)
);
--> statement-breakpoint
CREATE TABLE `correo_simulado` (
	`id` text PRIMARY KEY NOT NULL,
	`to_email` text NOT NULL,
	`usuario_id` text,
	`subject` text NOT NULL,
	`body_text` text NOT NULL,
	`contains_link` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "correo_contains_link_check" CHECK("correo_simulado"."contains_link" IN (0,1))
);
--> statement-breakpoint
CREATE INDEX `correo_simulado_created_idx` ON `correo_simulado` (`created_at`);--> statement-breakpoint
CREATE TABLE `enlace_acceso` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`type` text NOT NULL,
	`token_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`superseded_at` integer,
	`created_by` text,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "enlace_acceso_type_check" CHECK("enlace_acceso"."type" IN ('activation','reset'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `enlace_acceso_token_hash_unique` ON `enlace_acceso` (`token_hash`);--> statement-breakpoint
CREATE INDEX `enlace_acceso_usuario_idx` ON `enlace_acceso` (`usuario_id`,`type`,`created_at`);--> statement-breakpoint
CREATE TABLE `escuela_profesional` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`faculty` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `escuela_profesional_name_unique` ON `escuela_profesional` (`name`);--> statement-breakpoint
CREATE TABLE `especialidad` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`schedule_info` text NOT NULL,
	`bookable` integer NOT NULL,
	CONSTRAINT "especialidad_bookable_check" CHECK("especialidad"."bookable" IN (0,1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `especialidad_name_unique` ON `especialidad` (`name`);--> statement-breakpoint
CREATE TABLE `estudiante` (
	`usuario_id` text PRIMARY KEY NOT NULL,
	`student_code` text NOT NULL,
	`escuela_profesional_id` text NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`escuela_profesional_id`) REFERENCES `escuela_profesional`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "estudiante_code_check" CHECK(length("estudiante"."student_code") = 8 AND "estudiante"."student_code" NOT GLOB '*[^0-9]*')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `estudiante_student_code_unique` ON `estudiante` (`student_code`);--> statement-breakpoint
CREATE TABLE `evento_seguridad` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`occurred_at` integer NOT NULL,
	`target_usuario_id` text,
	`actor_usuario_id` text,
	`detail` text,
	FOREIGN KEY (`target_usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `evento_seguridad_target_idx` ON `evento_seguridad` (`target_usuario_id`,`occurred_at`);--> statement-breakpoint
CREATE TABLE `medico` (
	`usuario_id` text PRIMARY KEY NOT NULL,
	`cmp` text NOT NULL,
	`especialidad_id` text NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`especialidad_id`) REFERENCES `especialidad`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "medico_cmp_check" CHECK(length("medico"."cmp") BETWEEN 4 AND 6 AND "medico"."cmp" NOT GLOB '*[^0-9]*')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `medico_cmp_unique` ON `medico` (`cmp`);--> statement-breakpoint
CREATE INDEX `medico_especialidad_idx` ON `medico` (`especialidad_id`);--> statement-breakpoint
CREATE TABLE `preferencia_notificacion` (
	`usuario_id` text NOT NULL,
	`notification_type` text NOT NULL,
	`email_enabled` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`usuario_id`, `notification_type`),
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "preferencia_type_check" CHECK("preferencia_notificacion"."notification_type" IN ('appointment_booked','appointment_cancelled','appointment_rescheduled','appointment_reminder','penalty')),
	CONSTRAINT "preferencia_email_enabled_check" CHECK("preferencia_notificacion"."email_enabled" IN (0,1))
);
--> statement-breakpoint
CREATE TABLE `sesion` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`last_activity_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer,
	`revoked_reason` text,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "sesion_revoked_reason_check" CHECK("sesion"."revoked_reason" IS NULL OR "sesion"."revoked_reason" IN ('logout','password_changed','password_reset','account_suspended','account_inactive'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sesion_token_hash_unique` ON `sesion` (`token_hash`);--> statement-breakpoint
CREATE INDEX `sesion_usuario_idx` ON `sesion` (`usuario_id`);--> statement-breakpoint
CREATE TABLE `usuario` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`status_reason` text,
	`status_changed_at` integer,
	`first_names` text NOT NULL,
	`last_names` text NOT NULL,
	`dni` text NOT NULL,
	`phone` text,
	`search_text` text NOT NULL,
	`password_hash` text,
	`password_salt` text,
	`password_iterations` integer,
	`password_changed_at` integer,
	`activated_at` integer,
	`failed_login_count` integer DEFAULT 0 NOT NULL,
	`locked_until` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`created_by` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "usuario_role_check" CHECK("usuario"."role" IN ('student','doctor','admin')),
	CONSTRAINT "usuario_status_check" CHECK("usuario"."status" IN ('active','suspended','inactive')),
	CONSTRAINT "usuario_email_lower_check" CHECK("usuario"."email" = lower("usuario"."email")),
	CONSTRAINT "usuario_email_domain_check" CHECK("usuario"."email" LIKE '%_@unsch.edu.pe'),
	CONSTRAINT "usuario_dni_check" CHECK(length("usuario"."dni") = 8 AND "usuario"."dni" NOT GLOB '*[^0-9]*'),
	CONSTRAINT "usuario_phone_check" CHECK("usuario"."phone" IS NULL OR (length("usuario"."phone") = 9 AND "usuario"."phone" GLOB '9*' AND "usuario"."phone" NOT GLOB '*[^0-9]*')),
	CONSTRAINT "usuario_first_names_check" CHECK(length("usuario"."first_names") BETWEEN 1 AND 80),
	CONSTRAINT "usuario_last_names_check" CHECK(length("usuario"."last_names") BETWEEN 1 AND 80),
	CONSTRAINT "usuario_failed_login_check" CHECK("usuario"."failed_login_count" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `usuario_email_unique` ON `usuario` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `usuario_dni_unique` ON `usuario` (`dni`);--> statement-breakpoint
CREATE INDEX `usuario_role_idx` ON `usuario` (`role`);