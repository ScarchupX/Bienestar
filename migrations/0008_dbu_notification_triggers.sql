-- Migración manual (feature 004, data-model): triggers 1 a 3, avisos creados por la base de datos (research R4).
--> statement-breakpoint
CREATE TRIGGER `cita_notify_booked`
AFTER INSERT ON `cita`
WHEN NEW.status = 'scheduled'
BEGIN
	INSERT INTO `notificacion` (id, usuario_id, type, data, created_at)
	SELECT lower(hex(randomblob(16))), NEW.estudiante_id, 'appointment_booked',
		json_object('patient', u.first_names || ' ' || u.last_names, 'code', NEW.code, 'startsAt', NEW.starts_at,
		'doctor', d.first_names || ' ' || d.last_names, 'specialty', e.name, 'room', r.name,
		'dbuReason', CASE
			WHEN NEW.status = 'reschedule_required' THEN NEW.dbu_reason
			WHEN NEW.status = 'cancelled' AND NEW.cancelled_by <> NEW.estudiante_id THEN NEW.cancel_reason
		END),
		NEW.updated_at
	FROM `usuario` u, `usuario` d, `especialidad` e, `consultorio` r
	WHERE u.id = NEW.estudiante_id AND d.id = NEW.medico_id AND e.id = NEW.especialidad_id AND r.id = NEW.consultorio_id;
END;
--> statement-breakpoint
-- La reprogramación se detecta por el bloque o por salir de "requerida", no por la hora. Un cambio de
-- consultorio, de llegada o de inasistencia no avisa.
CREATE TRIGGER `cita_notify_change`
AFTER UPDATE OF status, bloque_id ON `cita`
WHEN (NEW.status IN ('cancelled', 'reschedule_required') AND OLD.status <> NEW.status)
	OR (NEW.status = 'scheduled' AND (NEW.bloque_id <> OLD.bloque_id OR OLD.status = 'reschedule_required'))
BEGIN
	INSERT INTO `notificacion` (id, usuario_id, type, data, created_at)
	SELECT lower(hex(randomblob(16))), NEW.estudiante_id,
		CASE NEW.status
			WHEN 'cancelled' THEN 'appointment_cancelled'
			WHEN 'reschedule_required' THEN 'reschedule_required'
			ELSE 'appointment_rescheduled'
		END,
		json_object('patient', u.first_names || ' ' || u.last_names, 'code', NEW.code, 'startsAt', NEW.starts_at,
		'doctor', d.first_names || ' ' || d.last_names, 'specialty', e.name, 'room', r.name,
		'dbuReason', CASE
			WHEN NEW.status = 'reschedule_required' THEN NEW.dbu_reason
			WHEN NEW.status = 'cancelled' AND NEW.cancelled_by <> NEW.estudiante_id THEN NEW.cancel_reason
		END),
		NEW.updated_at
	FROM `usuario` u, `usuario` d, `especialidad` e, `consultorio` r
	WHERE u.id = NEW.estudiante_id AND d.id = NEW.medico_id AND e.id = NEW.especialidad_id AND r.id = NEW.consultorio_id;
END;
--> statement-breakpoint
CREATE TRIGGER `penalidad_notify_created`
AFTER INSERT ON `penalidad`
WHEN NEW.status = 'active'
BEGIN
	INSERT INTO `notificacion` (id, usuario_id, type, data, created_at)
	SELECT lower(hex(randomblob(16))), NEW.estudiante_id, 'penalty',
		json_object('patient', u.first_names || ' ' || u.last_names, 'days', NEW.days, 'startsAt', NEW.starts_at, 'endsAt', NEW.ends_at),
		NEW.created_at
	FROM `usuario` u WHERE u.id = NEW.estudiante_id;
END;
--> statement-breakpoint
CREATE TRIGGER `penalidad_notify_revoked`
AFTER UPDATE OF status ON `penalidad`
WHEN NEW.status = 'revoked' AND OLD.status <> 'revoked'
BEGIN
	INSERT INTO `notificacion` (id, usuario_id, type, data, created_at)
	SELECT lower(hex(randomblob(16))), NEW.estudiante_id, 'penalty_revoked',
		json_object('patient', u.first_names || ' ' || u.last_names, 'days', NEW.days, 'startsAt', NEW.starts_at, 'endsAt', NEW.ends_at),
		NEW.revoked_at
	FROM `usuario` u WHERE u.id = NEW.estudiante_id;
END;
--> statement-breakpoint
-- Cola de correo según la preferencia (sin fila = activada); la alerta de fallo nunca se envía.
CREATE TRIGGER `notificacion_queue_email`
AFTER INSERT ON `notificacion`
WHEN NEW.type <> 'email_failed' AND NOT EXISTS (
	SELECT 1 FROM `preferencia_notificacion` p
	WHERE p.usuario_id = NEW.usuario_id AND p.email_enabled = 0
		AND p.notification_type = CASE NEW.type
			WHEN 'reschedule_required' THEN 'appointment_rescheduled'
			WHEN 'penalty_revoked' THEN 'penalty'
			ELSE NEW.type
		END
)
BEGIN
	INSERT INTO `notificacion_salida` (notificacion_id, status) VALUES (NEW.id, 'pending');
END;
