CREATE TABLE `adenda` (
	`id` text PRIMARY KEY NOT NULL,
	`consulta_id` text NOT NULL,
	`medico_id` text NOT NULL,
	`kind` text NOT NULL,
	`text` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`consulta_id`) REFERENCES `consulta`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`medico_id`) REFERENCES `medico`(`usuario_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "adenda_kind_check" CHECK("adenda"."kind" IN ('manual','prescription_issued','prescription_annulled')),
	CONSTRAINT "adenda_text_check" CHECK(length("adenda"."text") BETWEEN 5 AND 1000)
);
--> statement-breakpoint
CREATE INDEX `adenda_consulta_idx` ON `adenda` (`consulta_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `antecedente` (
	`estudiante_id` text PRIMARY KEY NOT NULL,
	`blood_type` text,
	`allergies` text,
	`clinical_risk` text,
	`risk_note` text,
	`vaccination` text,
	`vaccination_note` text,
	`version` integer DEFAULT 1 NOT NULL,
	`updated_at` integer,
	`updated_by` text,
	FOREIGN KEY (`estudiante_id`) REFERENCES `historial_clinico`(`estudiante_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`updated_by`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "antecedente_blood_check" CHECK("antecedente"."blood_type" IS NULL OR "antecedente"."blood_type" IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
	CONSTRAINT "antecedente_risk_check" CHECK("antecedente"."clinical_risk" IS NULL OR "antecedente"."clinical_risk" IN ('low','moderate','high')),
	CONSTRAINT "antecedente_vaccination_check" CHECK("antecedente"."vaccination" IS NULL OR "antecedente"."vaccination" IN ('complete','incomplete')),
	CONSTRAINT "antecedente_length_check" CHECK(length(coalesce("antecedente"."allergies", '')) <= 500 AND length(coalesce("antecedente"."risk_note", '')) <= 200 AND length(coalesce("antecedente"."vaccination_note", '')) <= 200)
);
--> statement-breakpoint
CREATE TABLE `auditoria_clinica` (
	`id` text PRIMARY KEY NOT NULL,
	`occurred_at` integer NOT NULL,
	`actor_id` text NOT NULL,
	`action` text NOT NULL,
	`estudiante_id` text,
	`resource_type` text NOT NULL,
	`resource_id` text,
	`field` text,
	`old_value` text,
	`new_value` text,
	FOREIGN KEY (`actor_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "auditoria_action_check" CHECK("auditoria_clinica"."action" IN ('arrival_marked','arrival_undone','arrival_removed','no_show_marked','no_show_undone','consultation_saved','prescription_issued','prescription_annulled','certificate_issued','antecedent_changed','addendum_added','viewed','denied')),
	CONSTRAINT "auditoria_resource_check" CHECK("auditoria_clinica"."resource_type" IN ('appointment','record','consultation','prescription','certificate','antecedent','patients','catalog'))
);
--> statement-breakpoint
CREATE INDEX `auditoria_estudiante_idx` ON `auditoria_clinica` (`estudiante_id`,`occurred_at`);--> statement-breakpoint
CREATE INDEX `auditoria_actor_idx` ON `auditoria_clinica` (`actor_id`,`occurred_at`);--> statement-breakpoint
CREATE TABLE `borrador_consulta` (
	`cita_id` text PRIMARY KEY NOT NULL,
	`medico_id` text NOT NULL,
	`content` text NOT NULL,
	`version` integer NOT NULL,
	`editor_id` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`cita_id`) REFERENCES `cita`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`medico_id`) REFERENCES `medico`(`usuario_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "borrador_version_check" CHECK("borrador_consulta"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE `codigo_cie10` (
	`code` text PRIMARY KEY NOT NULL,
	`description` text NOT NULL,
	`search_text` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `consulta` (
	`id` text PRIMARY KEY NOT NULL,
	`cita_id` text NOT NULL,
	`estudiante_id` text NOT NULL,
	`medico_id` text NOT NULL,
	`appointment_starts_at` integer NOT NULL,
	`registered_at` integer NOT NULL,
	`late_record` integer NOT NULL,
	`symptoms` text NOT NULL,
	`physical_exam` text,
	`observations` text NOT NULL,
	FOREIGN KEY (`cita_id`) REFERENCES `cita`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`estudiante_id`) REFERENCES `estudiante`(`usuario_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`medico_id`) REFERENCES `medico`(`usuario_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "consulta_late_check" CHECK("consulta"."late_record" IN (0,1)),
	CONSTRAINT "consulta_text_check" CHECK(length("consulta"."symptoms") BETWEEN 1 AND 2000 AND length("consulta"."observations") BETWEEN 1 AND 2000 AND length(coalesce("consulta"."physical_exam", '')) <= 2000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `consulta_cita_id_unique` ON `consulta` (`cita_id`);--> statement-breakpoint
CREATE INDEX `consulta_estudiante_idx` ON `consulta` (`estudiante_id`,`appointment_starts_at`);--> statement-breakpoint
CREATE INDEX `consulta_medico_idx` ON `consulta` (`medico_id`,`estudiante_id`);--> statement-breakpoint
CREATE TABLE `contador_clinico` (
	`kind` text NOT NULL,
	`year` integer NOT NULL,
	`last_number` integer NOT NULL,
	PRIMARY KEY(`kind`, `year`),
	CONSTRAINT "contador_clinico_kind_check" CHECK("contador_clinico"."kind" IN ('HC','R','DM'))
);
--> statement-breakpoint
CREATE TABLE `descanso_medico` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`consulta_id` text NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`issued_at` integer NOT NULL,
	FOREIGN KEY (`consulta_id`) REFERENCES `consulta`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "descanso_duration_check" CHECK("descanso_medico"."ends_at" = "descanso_medico"."starts_at" + 86400000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `descanso_medico_code_unique` ON `descanso_medico` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `descanso_medico_consulta_id_unique` ON `descanso_medico` (`consulta_id`);--> statement-breakpoint
CREATE TABLE `detalle_receta` (
	`receta_id` text NOT NULL,
	`position` integer NOT NULL,
	`medicamento_id` text NOT NULL,
	`medication_name` text NOT NULL,
	`presentation` text NOT NULL,
	`dose` text NOT NULL,
	`frequency` text NOT NULL,
	`duration` text NOT NULL,
	`quantity` integer NOT NULL,
	PRIMARY KEY(`receta_id`, `position`),
	FOREIGN KEY (`receta_id`) REFERENCES `receta`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`medicamento_id`) REFERENCES `medicamento`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "detalle_position_check" CHECK("detalle_receta"."position" BETWEEN 1 AND 10),
	CONSTRAINT "detalle_text_check" CHECK(length("detalle_receta"."dose") BETWEEN 1 AND 100 AND length("detalle_receta"."frequency") BETWEEN 1 AND 100 AND length("detalle_receta"."duration") BETWEEN 1 AND 100),
	CONSTRAINT "detalle_quantity_check" CHECK("detalle_receta"."quantity" BETWEEN 1 AND 999)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `detalle_medicamento_unique` ON `detalle_receta` (`receta_id`,`medicamento_id`);--> statement-breakpoint
CREATE TABLE `diagnostico` (
	`consulta_id` text NOT NULL,
	`rank` text NOT NULL,
	`code` text NOT NULL,
	`description` text NOT NULL,
	`type` text NOT NULL,
	PRIMARY KEY(`consulta_id`, `rank`),
	FOREIGN KEY (`consulta_id`) REFERENCES `consulta`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`code`) REFERENCES `codigo_cie10`(`code`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "diagnostico_rank_check" CHECK("diagnostico"."rank" IN ('primary','secondary')),
	CONSTRAINT "diagnostico_type_check" CHECK("diagnostico"."type" IN ('presumptive','definitive'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `diagnostico_code_unique` ON `diagnostico` (`consulta_id`,`code`);--> statement-breakpoint
CREATE TABLE `historial_clinico` (
	`estudiante_id` text PRIMARY KEY NOT NULL,
	`number` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`estudiante_id`) REFERENCES `estudiante`(`usuario_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `historial_clinico_number_unique` ON `historial_clinico` (`number`);--> statement-breakpoint
CREATE TABLE `medicamento` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`presentation` text NOT NULL,
	`stock` integer NOT NULL,
	`min_stock` integer NOT NULL,
	`lot` text NOT NULL,
	`expires_at` integer NOT NULL,
	CONSTRAINT "medicamento_stock_check" CHECK("medicamento"."stock" >= 0 AND "medicamento"."min_stock" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `medicamento_code_unique` ON `medicamento` (`code`);--> statement-breakpoint
CREATE TABLE `receta` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`consulta_id` text NOT NULL,
	`estudiante_id` text NOT NULL,
	`medico_id` text NOT NULL,
	`kind` text NOT NULL,
	`request_id` text,
	`issued_at` integer NOT NULL,
	`annulled_at` integer,
	`annul_reason` text,
	FOREIGN KEY (`consulta_id`) REFERENCES `consulta`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`estudiante_id`) REFERENCES `estudiante`(`usuario_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`medico_id`) REFERENCES `medico`(`usuario_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "receta_kind_check" CHECK("receta"."kind" IN ('primary','complementary')),
	CONSTRAINT "receta_annul_check" CHECK(("receta"."annulled_at" IS NULL) = ("receta"."annul_reason" IS NULL) AND coalesce(length("receta"."annul_reason") BETWEEN 5 AND 200, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `receta_code_unique` ON `receta` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `receta_request_id_unique` ON `receta` (`request_id`);--> statement-breakpoint
CREATE INDEX `receta_estudiante_idx` ON `receta` (`estudiante_id`,`issued_at`);--> statement-breakpoint
CREATE INDEX `receta_consulta_idx` ON `receta` (`consulta_id`);--> statement-breakpoint
CREATE TABLE `signos_vitales` (
	`consulta_id` text PRIMARY KEY NOT NULL,
	`bp_systolic` integer,
	`bp_diastolic` integer,
	`heart_rate` integer,
	`respiratory_rate` integer,
	`temperature_tenths` integer,
	`oxygen_saturation` integer,
	`weight_tenths` integer,
	`height_cm` integer,
	FOREIGN KEY (`consulta_id`) REFERENCES `consulta`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "signos_ranges_check" CHECK(coalesce("signos_vitales"."bp_systolic" BETWEEN 60 AND 250, 1) AND coalesce("signos_vitales"."bp_diastolic" BETWEEN 30 AND 150, 1)
				AND coalesce("signos_vitales"."heart_rate" BETWEEN 30 AND 220, 1) AND coalesce("signos_vitales"."respiratory_rate" BETWEEN 5 AND 60, 1)
				AND coalesce("signos_vitales"."temperature_tenths" BETWEEN 340 AND 430, 1) AND coalesce("signos_vitales"."oxygen_saturation" BETWEEN 50 AND 100, 1)
				AND coalesce("signos_vitales"."weight_tenths" BETWEEN 200 AND 3000, 1) AND coalesce("signos_vitales"."height_cm" BETWEEN 100 AND 230, 1)),
	CONSTRAINT "signos_pressure_check" CHECK(("signos_vitales"."bp_systolic" IS NULL) = ("signos_vitales"."bp_diastolic" IS NULL) AND coalesce("signos_vitales"."bp_systolic" > "signos_vitales"."bp_diastolic", 1))
);
--> statement-breakpoint
CREATE TABLE `tratamiento` (
	`consulta_id` text PRIMARY KEY NOT NULL,
	`instructions` text,
	`duration_days` integer,
	FOREIGN KEY (`consulta_id`) REFERENCES `consulta`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "tratamiento_check" CHECK(length(coalesce("tratamiento"."instructions", '')) <= 2000 AND coalesce("tratamiento"."duration_days" BETWEEN 1 AND 365, 1))
);
--> statement-breakpoint
ALTER TABLE `cita` ADD `arrived_at` integer;--> statement-breakpoint
ALTER TABLE `cita` ADD `arrival_late` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `cita` ADD `no_show_at` integer;