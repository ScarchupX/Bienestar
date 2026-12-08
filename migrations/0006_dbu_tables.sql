CREATE TABLE `control_inasistencia` (
	`id` integer PRIMARY KEY NOT NULL,
	`enabled_at` integer NOT NULL,
	CONSTRAINT "control_inasistencia_id_check" CHECK("control_inasistencia"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `dispensacion` (
	`id` text PRIMARY KEY NOT NULL,
	`receta_id` text NOT NULL,
	`request_id` text NOT NULL,
	`actor_id` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`receta_id`) REFERENCES `receta`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dispensacion_request_id_unique` ON `dispensacion` (`request_id`);--> statement-breakpoint
CREATE INDEX `dispensacion_receta_idx` ON `dispensacion` (`receta_id`);--> statement-breakpoint
CREATE TABLE `inasistencia` (
	`cita_id` text PRIMARY KEY NOT NULL,
	`estudiante_id` text NOT NULL,
	`cycle` text NOT NULL,
	`origin` text NOT NULL,
	`state` text NOT NULL,
	`penalidad_id` text,
	`marked_at` integer NOT NULL,
	`confirmed_at` integer,
	`confirmed_by` text,
	`resolved_at` integer,
	`resolved_by` text,
	`note` text,
	FOREIGN KEY (`cita_id`) REFERENCES `cita`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`estudiante_id`) REFERENCES `estudiante`(`usuario_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`penalidad_id`) REFERENCES `penalidad`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`confirmed_by`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`resolved_by`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "inasistencia_cycle_check" CHECK("inasistencia"."cycle" GLOB '[0-9][0-9][0-9][0-9]-[12]'),
	CONSTRAINT "inasistencia_origin_check" CHECK("inasistencia"."origin" IN ('doctor','system')),
	CONSTRAINT "inasistencia_state_check" CHECK("inasistencia"."state" IN ('pending','countable','justified','forgiven','undone'))
);
--> statement-breakpoint
CREATE INDEX `inasistencia_estudiante_idx` ON `inasistencia` (`estudiante_id`,`cycle`,`state`);--> statement-breakpoint
CREATE TABLE `lote_medicamento` (
	`id` text PRIMARY KEY NOT NULL,
	`medicamento_id` text NOT NULL,
	`number` text NOT NULL,
	`quantity` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`medicamento_id`) REFERENCES `medicamento`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "lote_quantity_check" CHECK("lote_medicamento"."quantity" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lote_numero_unique` ON `lote_medicamento` (`medicamento_id`,`number`);--> statement-breakpoint
CREATE TABLE `movimiento_inventario` (
	`id` text PRIMARY KEY NOT NULL,
	`medicamento_id` text NOT NULL,
	`lote_id` text NOT NULL,
	`type` text NOT NULL,
	`quantity` integer NOT NULL,
	`balance` integer NOT NULL,
	`dispensacion_id` text,
	`item_position` integer,
	`reason` text,
	`request_id` text,
	`actor_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`medicamento_id`) REFERENCES `medicamento`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`lote_id`) REFERENCES `lote_medicamento`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`dispensacion_id`) REFERENCES `dispensacion`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "movimiento_quantity_check" CHECK(("movimiento_inventario"."type" = 'in' AND "movimiento_inventario"."quantity" > 0) OR ("movimiento_inventario"."type" IN ('dispense','writeoff') AND "movimiento_inventario"."quantity" < 0)),
	CONSTRAINT "movimiento_balance_check" CHECK("movimiento_inventario"."balance" >= 0),
	CONSTRAINT "movimiento_reason_check" CHECK("movimiento_inventario"."type" <> 'writeoff' OR "movimiento_inventario"."reason" IS NOT NULL),
	CONSTRAINT "movimiento_dispense_check" CHECK(("movimiento_inventario"."type" = 'dispense') = ("movimiento_inventario"."dispensacion_id" IS NOT NULL) AND ("movimiento_inventario"."type" = 'dispense') = ("movimiento_inventario"."item_position" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `movimiento_inventario_request_id_unique` ON `movimiento_inventario` (`request_id`);--> statement-breakpoint
CREATE INDEX `movimiento_medicamento_idx` ON `movimiento_inventario` (`medicamento_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `movimiento_dispensacion_idx` ON `movimiento_inventario` (`dispensacion_id`);--> statement-breakpoint
CREATE TABLE `notificacion` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`type` text NOT NULL,
	`data` text NOT NULL,
	`dedupe_key` text,
	`created_at` integer NOT NULL,
	`read_at` integer,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "notificacion_type_check" CHECK("notificacion"."type" IN ('appointment_booked','appointment_cancelled','appointment_rescheduled','reschedule_required','appointment_reminder','penalty','penalty_revoked','email_failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `notificacion_dedupe_key_unique` ON `notificacion` (`dedupe_key`);--> statement-breakpoint
CREATE INDEX `notificacion_usuario_idx` ON `notificacion` (`usuario_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `notificacion_salida` (
	`notificacion_id` text PRIMARY KEY NOT NULL,
	`status` text NOT NULL,
	`to_email` text,
	`subject` text,
	`body_text` text,
	`error` text,
	`processed_at` integer,
	FOREIGN KEY (`notificacion_id`) REFERENCES `notificacion`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "notificacion_salida_status_check" CHECK("notificacion_salida"."status" IN ('pending','sending','sent','simulated','failed'))
);
--> statement-breakpoint
CREATE INDEX `notificacion_salida_status_idx` ON `notificacion_salida` (`status`);--> statement-breakpoint
ALTER TABLE `medicamento` ADD `version` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `penalidad` ADD `revoked_at` integer;--> statement-breakpoint
ALTER TABLE `penalidad` ADD `revoked_by` text REFERENCES usuario(id);--> statement-breakpoint
ALTER TABLE `penalidad` ADD `revoke_reason` text;--> statement-breakpoint
ALTER TABLE `penalidad` ADD `first_cita_id` text REFERENCES cita(id);--> statement-breakpoint
ALTER TABLE `penalidad` ADD `second_cita_id` text REFERENCES cita(id);--> statement-breakpoint
ALTER TABLE `penalidad` ADD `completed_at` integer;