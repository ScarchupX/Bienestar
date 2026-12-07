/**
 * Citas programadas que una operación de la DBU dejaría sin horario (FR-012). Una "condición" es SQL
 * sobre el alias `c` (la tabla `cita`).
 */
import type { AffectedAppointment } from "@shared/appointments";
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { clearGuardStatement, guardStatement, inList, isGuardError, runStatements, type Statement } from "./db-utils";

/** Solo las programadas que aún no empiezan pueden verse afectadas. */
export function affectedWhere(condition: SQL, now: number): SQL {
	return sql`c.status = 'scheduled' AND c.starts_at > ${now} AND (${condition})`;
}

export async function findAffected(db: Db, condition: SQL, now: number): Promise<AffectedAppointment[]> {
	// Nunca se selecciona el motivo de consulta (FR-037).
	return db.all<AffectedAppointment>(sql`
		SELECT c.id AS id, c.code AS code, u.first_names || ' ' || u.last_names AS studentName,
			e.student_code AS studentCode, c.starts_at AS startsAt
		FROM cita c
		JOIN estudiante e ON e.usuario_id = c.estudiante_id
		JOIN usuario u ON u.id = c.estudiante_id
		WHERE ${affectedWhere(condition, now)}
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
	/** Cambios propios de la operación. */
	statements: Statement[];
	/** Se ejecuta si la base rechaza el batch por otra causa. */
	onError?: (error: unknown) => Promise<Error | undefined>;
}

/**
 * Aplica una operación de la DBU y marca sus citas como "Reprogramación requerida" en un único batch
 * (research R6). Sin la confirmación de todas las citas afectadas no cambia nada.
 */
export async function runWithAffected(db: Db, operation: AffectedOperation): Promise<D1Result[]> {
	const { condition, confirmedAppointmentIds = [], actorId, now, unchanged = sql`1 = 1`, statements } = operation;
	const reason = operation.reason?.trim() ?? "";
	const confirmed = new Set(confirmedAppointmentIds);
	const requireConfirmation = async () => {
		const affected = await findAffected(db, condition, now);
		if (affected.some((item) => !confirmed.has(item.id))) throw new AppError("APPOINTMENTS_AFFECTED", { affected });
		return affected;
	};
	const affected = await requireConfirmation();
	if (affected.length > 0 && !reason) {
		throw new AppError("VALIDATION_ERROR", { fields: { affectedReason: "Indica el motivo que verá el estudiante." } });
	}

	const where = affectedWhere(condition, now);
	try {
		const results = await runStatements(db, [
			guardStatement(sql`(${unchanged}) AND NOT EXISTS (
				SELECT 1 FROM cita c WHERE ${where} AND c.id NOT IN ${inList([...confirmed])})`),
			sql`
				INSERT INTO historial_cambio_cita (id, cita_id, type, occurred_at, actor_id, from_starts_at, from_medico_id, detail)
				SELECT lower(hex(randomblob(16))), c.id, 'reschedule_required', ${now}, ${actorId}, c.starts_at, c.medico_id, ${reason}
				FROM cita c WHERE ${where}`,
			sql`
				UPDATE cita AS c SET status = 'reschedule_required', dbu_reason = ${reason}, version = c.version + 1, updated_at = ${now}
				WHERE ${where}`,
			...statements,
			clearGuardStatement(),
		]);
		return results.slice(3, -1);
	} catch (error) {
		if (isGuardError(error)) {
			await requireConfirmation();
			throw operation.onChanged?.() ?? error;
		}
		throw (await operation.onError?.(error)) ?? error;
	}
}
