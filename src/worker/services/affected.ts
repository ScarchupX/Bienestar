/**
 * Citas programadas que una operación de la DBU dejaría sin horario (FR-012). Una "condición" es SQL
 * sobre el alias `c` (la tabla `cita`).
 */
import type { AffectedAppointment } from "@shared/appointments";
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { clearGuardStatement, guardStatement, inList, isGuardError, runStatements, type Statement } from "./db-utils";

/**
 * Solo las programadas que aún no empiezan y sin llegada pueden verse afectadas. Si el médico deja de
 * atender (`doctorLeaves`), también las que tienen llegada, aunque hayan empezado (feature 003, FR-007).
 */
export function affectedWhere(condition: SQL, now: number, doctorLeaves = false): SQL {
	const which = doctorLeaves
		? sql`(c.arrived_at IS NOT NULL OR c.starts_at > ${now})`
		: sql`c.arrived_at IS NULL AND c.starts_at > ${now}`;
	return sql`c.status = 'scheduled' AND ${which} AND (${condition})`;
}

export async function findAffected(db: Db, condition: SQL, now: number, doctorLeaves = false): Promise<AffectedAppointment[]> {
	// Nunca se selecciona el motivo de consulta (FR-037).
	return db.all<AffectedAppointment>(sql`
		SELECT c.id AS id, c.code AS code, u.first_names || ' ' || u.last_names AS studentName,
			e.student_code AS studentCode, c.starts_at AS startsAt
		FROM cita c
		JOIN estudiante e ON e.usuario_id = c.estudiante_id
		JOIN usuario u ON u.id = c.estudiante_id
		WHERE ${affectedWhere(condition, now, doctorLeaves)}
		ORDER BY c.starts_at, c.code`);
}

export interface AffectedOperation {
	/** Citas que la operación deja sin horario (alias `c`). */
	condition: SQL;
	confirmedAppointmentIds?: readonly string[];
	/** Motivo que verá el estudiante. */
	reason?: string | null;
	actorId: string;
	now: number;
	/** El registro que se modifica sigue como cuando el administrador lo leyó. */
	unchanged?: SQL;
	onChanged?: () => Error;
	/** El médico deja de atender: suspensión, desactivación o cambio de especialidad. */
	leavingDoctorId?: string;
	/** Cambios propios de la operación. */
	statements: Statement[];
	/** Se ejecuta si la base rechaza el batch por otra causa. */
	onError?: (error: unknown) => Promise<Error | undefined>;
}

/**
 * Pacientes ya en espera cuando su médico deja de atender: se audita la llegada que se borra y se
 * cancela (sin contar contra el estudiante) la que dejaría dos citas activas en la especialidad.
 */
function waitingStatements({ actorId, now, leavingDoctorId }: AffectedOperation, where: SQL, reason: string): Statement[] {
	const duplicated = sql`${where} AND c.arrived_at IS NOT NULL AND EXISTS (
		SELECT 1 FROM cita o
		WHERE o.id <> c.id AND o.estudiante_id = c.estudiante_id AND o.especialidad_id = c.especialidad_id AND (
			o.status = 'reschedule_required'
			OR (o.status = 'scheduled' AND o.starts_at > ${now} AND NOT (o.medico_id = c.medico_id AND o.arrived_at IS NOT NULL))
			OR (o.status = 'scheduled' AND o.arrived_at IS NOT NULL AND o.medico_id = c.medico_id AND o.starts_at > c.starts_at)))`;
	const cancelReason = sql`substr('DBU: ' || ${reason}, 1, 300)`;
	return [
		sql`
			INSERT INTO auditoria_clinica (id, occurred_at, actor_id, action, estudiante_id, resource_type, resource_id)
			SELECT lower(hex(randomblob(16))), ${now}, ${actorId}, 'arrival_removed', c.estudiante_id, 'appointment', c.id
			FROM cita c WHERE ${where} AND c.arrived_at IS NOT NULL`,
		sql`
			INSERT INTO historial_cambio_cita (id, cita_id, type, occurred_at, actor_id, from_starts_at, from_medico_id, detail)
			SELECT lower(hex(randomblob(16))), c.id, 'cancelled', ${now}, ${actorId}, c.starts_at, c.medico_id, ${cancelReason}
			FROM cita c WHERE ${duplicated}`,
		sql`
			UPDATE cita AS c SET status = 'cancelled', cancelled_at = ${now}, cancelled_by = ${actorId}, cancel_reason = ${cancelReason},
				cancel_late = 0, cancel_counts = 0, arrived_at = NULL, arrival_late = 0, version = c.version + 1, updated_at = ${now}
			WHERE ${duplicated}`,
		sql`DELETE FROM borrador_consulta WHERE medico_id = ${leavingDoctorId}`,
	];
}

/**
 * Aplica una operación de la DBU y marca sus citas como "Reprogramación requerida" en un único batch
 * (research R6). Sin la confirmación de todas las citas afectadas no cambia nada.
 */
export async function runWithAffected(db: Db, operation: AffectedOperation): Promise<D1Result[]> {
	const { condition, confirmedAppointmentIds = [], actorId, now, unchanged = sql`1 = 1`, statements } = operation;
	const reason = operation.reason?.trim() ?? "";
	const confirmed = new Set(confirmedAppointmentIds);
	const doctorLeaves = operation.leavingDoctorId !== undefined;
	const requireConfirmation = async () => {
		const affected = await findAffected(db, condition, now, doctorLeaves);
		if (affected.some((item) => !confirmed.has(item.id))) throw new AppError("APPOINTMENTS_AFFECTED", { affected });
		return affected;
	};
	const affected = await requireConfirmation();
	if (affected.length > 0 && !reason) {
		throw new AppError("VALIDATION_ERROR", { fields: { affectedReason: "Indica el motivo que verá el estudiante." } });
	}

	const where = affectedWhere(condition, now, doctorLeaves);
	const waiting = doctorLeaves ? waitingStatements(operation, where, reason) : [];
	try {
		const results = await runStatements(db, [
			guardStatement(sql`(${unchanged}) AND NOT EXISTS (
				SELECT 1 FROM cita c WHERE ${where} AND c.id NOT IN ${inList([...confirmed])})`),
			...waiting,
			sql`
				INSERT INTO historial_cambio_cita (id, cita_id, type, occurred_at, actor_id, from_starts_at, from_medico_id, detail)
				SELECT lower(hex(randomblob(16))), c.id, 'reschedule_required', ${now}, ${actorId}, c.starts_at, c.medico_id, ${reason}
				FROM cita c WHERE ${where}`,
			sql`
				UPDATE cita AS c SET status = 'reschedule_required', dbu_reason = ${reason}, arrived_at = NULL, arrival_late = 0,
					version = c.version + 1, updated_at = ${now}
				WHERE ${where}`,
			...statements,
			clearGuardStatement(),
		]);
		return results.slice(3 + waiting.length, -1);
	} catch (error) {
		if (isGuardError(error)) {
			await requireConfirmation();
			throw operation.onChanged?.() ?? error;
		}
		throw (await operation.onError?.(error)) ?? error;
	}
}
