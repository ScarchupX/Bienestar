-- Migración manual (feature 002, data-model): índices únicos parciales, triggers y datos fijos.

-- RN08: una sola cita activa por bloque.
CREATE UNIQUE INDEX `cita_bloque_activo_unique` ON `cita` (`bloque_id`) WHERE `status` IN ('scheduled','attended','no_show');
--> statement-breakpoint
-- RN07: sin cruces de horario del estudiante (los bloques empiezan en punto o y media).
CREATE UNIQUE INDEX `cita_estudiante_hora_unique` ON `cita` (`estudiante_id`, `starts_at`) WHERE `status` IN ('scheduled','attended','no_show');
--> statement-breakpoint
CREATE UNIQUE INDEX `bloque_medico_hora_unique` ON `bloque_horario` (`medico_id`, `starts_at`) WHERE `retired_at` IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX `bloque_consultorio_hora_unique` ON `bloque_horario` (`consultorio_id`, `starts_at`) WHERE `retired_at` IS NULL;
--> statement-breakpoint
-- RN07: una cita activa por especialidad (depende de la hora, por eso no es un índice).
CREATE TRIGGER `cita_one_active_per_specialty_insert`
BEFORE INSERT ON `cita`
WHEN NEW.status = 'scheduled'
BEGIN
	SELECT RAISE(ABORT, 'RN07_SPECIALTY')
	WHERE EXISTS (
		SELECT 1 FROM `cita` AS other
		WHERE other.id <> NEW.id
			AND other.estudiante_id = NEW.estudiante_id
			AND other.especialidad_id = NEW.especialidad_id
			AND (other.status = 'reschedule_required' OR (other.status = 'scheduled' AND other.starts_at > NEW.updated_at))
	);
END;
--> statement-breakpoint
CREATE TRIGGER `cita_one_active_per_specialty_update`
BEFORE UPDATE ON `cita`
WHEN NEW.status = 'scheduled'
BEGIN
	SELECT RAISE(ABORT, 'RN07_SPECIALTY')
	WHERE EXISTS (
		SELECT 1 FROM `cita` AS other
		WHERE other.id <> NEW.id
			AND other.estudiante_id = NEW.estudiante_id
			AND other.especialidad_id = NEW.especialidad_id
			AND (other.status = 'reschedule_required' OR (other.status = 'scheduled' AND other.starts_at > NEW.updated_at))
	);
END;
--> statement-breakpoint
-- FR-005: sin cruces de programaciones por médico o consultorio en toda la vigencia.
CREATE TRIGGER `horario_atencion_no_overlap_insert`
BEFORE INSERT ON `horario_atencion`
WHEN NEW.deactivated_at IS NULL
BEGIN
	SELECT RAISE(ABORT, 'SCHEDULE_CROSS')
	WHERE EXISTS (
		SELECT 1 FROM `horario_atencion` AS other
		WHERE other.id <> NEW.id
			AND other.deactivated_at IS NULL
			AND (other.medico_id = NEW.medico_id OR other.consultorio_id = NEW.consultorio_id)
			AND (other.weekdays & NEW.weekdays) <> 0
			AND other.start_minute < NEW.end_minute AND NEW.start_minute < other.end_minute
			AND other.valid_from_at < NEW.valid_to_at AND NEW.valid_from_at < other.valid_to_at
	);
END;
--> statement-breakpoint
CREATE TRIGGER `horario_atencion_no_overlap_update`
BEFORE UPDATE OF `medico_id`, `consultorio_id`, `weekdays`, `start_minute`, `end_minute`, `valid_from_at`, `valid_to_at`, `deactivated_at` ON `horario_atencion`
WHEN NEW.deactivated_at IS NULL
BEGIN
	SELECT RAISE(ABORT, 'SCHEDULE_CROSS')
	WHERE EXISTS (
		SELECT 1 FROM `horario_atencion` AS other
		WHERE other.id <> NEW.id
			AND other.deactivated_at IS NULL
			AND (other.medico_id = NEW.medico_id OR other.consultorio_id = NEW.consultorio_id)
			AND (other.weekdays & NEW.weekdays) <> 0
			AND other.start_minute < NEW.end_minute AND NEW.start_minute < other.end_minute
			AND other.valid_from_at < NEW.valid_to_at AND NEW.valid_from_at < other.valid_to_at
	);
END;
--> statement-breakpoint
-- Las citas nunca se eliminan (FR-025) y su historial es de solo inserción.
CREATE TRIGGER `cita_no_delete`
BEFORE DELETE ON `cita`
BEGIN
	SELECT RAISE(ABORT, 'cita no se elimina');
END;
--> statement-breakpoint
CREATE TRIGGER `historial_cambio_cita_no_update`
BEFORE UPDATE ON `historial_cambio_cita`
BEGIN
	SELECT RAISE(ABORT, 'historial_cambio_cita es de solo lectura');
END;
--> statement-breakpoint
CREATE TRIGGER `historial_cambio_cita_no_delete`
BEFORE DELETE ON `historial_cambio_cita`
BEGIN
	SELECT RAISE(ABORT, 'historial_cambio_cita es de solo lectura');
END;
--> statement-breakpoint
-- Lista fija de consultorios, presente en todos los entornos (FR-002, FR-040).
INSERT INTO `consultorio` (`id`, `name`, `location`) VALUES
	('con-medicina', 'Consultorio 1 - Medicina', 'Bienestar Universitario, primer piso'),
	('con-odontologia', 'Consultorio 2 - Odontología', 'Bienestar Universitario, primer piso'),
	('con-psicologia', 'Consultorio 3 - Psicología', 'Bienestar Universitario, segundo piso'),
	('con-nutricion', 'Consultorio 4 - Nutrición', 'Bienestar Universitario, segundo piso'),
	('con-multiple', 'Consultorio 5 - Uso múltiple', 'Bienestar Universitario, segundo piso');
--> statement-breakpoint
-- Días (máscara lun=1 … dom=64) y horas de atención de las especialidades ya cargadas (requisitos §8).
UPDATE `especialidad` SET `weekdays` = 31, `opens_minute` = 480, `closes_minute` = 1080 WHERE `name` = 'Medicina General';
--> statement-breakpoint
UPDATE `especialidad` SET `weekdays` = 31, `opens_minute` = 480, `closes_minute` = 960 WHERE `name` = 'Odontología';
--> statement-breakpoint
UPDATE `especialidad` SET `weekdays` = 63, `opens_minute` = 510, `closes_minute` = 1020 WHERE `name` = 'Psicología y Psicopedagogía';
--> statement-breakpoint
UPDATE `especialidad` SET `weekdays` = 21, `opens_minute` = 540, `closes_minute` = 780 WHERE `name` = 'Nutrición y Dietética';
--> statement-breakpoint
UPDATE `especialidad` SET `weekdays` = 127, `opens_minute` = 0, `closes_minute` = 1440 WHERE `name` = 'Tópico de Urgencias';
