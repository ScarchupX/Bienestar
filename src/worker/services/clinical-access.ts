/** Autorización clínica por recurso en un solo lugar (research R3; FR-028, FR-029, FR-035). */
import { limaDateOf, RECORD_DAYS } from "@shared/clinical";
import { addLimaDays, limaToUtc } from "@shared/datetime";
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { recordAudit, type AuditResource } from "./clinical-audit";

/** Subconsulta con los `estudiante_id` que son pacientes del médico (data-model, "Es paciente de"). */
export function patientIdsQuery(doctorId: string, now: number): SQL {
	const today = limaDateOf(now);
	const todayStart = limaToUtc(today);
	const tomorrow = limaToUtc(addLimaDays(today, 1));
	const windowStart = limaToUtc(addLimaDays(today, -RECORD_DAYS));
	return sql`
		SELECT estudiante_id FROM consulta WHERE medico_id = ${doctorId}
		UNION
		SELECT estudiante_id FROM cita WHERE medico_id = ${doctorId} AND (
			(status IN ('scheduled','attended') AND starts_at >= ${todayStart} AND starts_at < ${tomorrow})
			OR (status = 'scheduled' AND arrived_at IS NOT NULL)
			OR (status = 'scheduled' AND starts_at >= ${windowStart} AND starts_at < ${tomorrow}))`;
}

export async function isPatientOf(db: Db, doctorId: string, studentId: string, now: number): Promise<boolean> {
	const [row] = await db.all<{ found: number }>(
		sql`SELECT 1 AS found FROM (${patientIdsQuery(doctorId, now)}) WHERE estudiante_id = ${studentId}`,
	);
	return row !== undefined;
}

export interface Denial {
	actorId: string;
	resourceType: AuditResource;
	resourceId?: string | null;
	studentId?: string | null;
	now: number;
}

/** Registra el intento y responde igual exista o no el recurso. */
export async function denyClinical(db: Db, denial: Denial): Promise<never> {
	await recordAudit(db, { ...denial, action: "denied" });
	throw new AppError("CLINICAL_ACCESS_DENIED");
}

/** Ficha, borrador o guardado de una cita ajena o inexistente: se audita y responde 404 (R3). */
export async function denyAppointment(db: Db, doctorId: string, appointmentId: string, now: number): Promise<never> {
	await recordAudit(db, {
		actorId: doctorId,
		action: "denied",
		resourceType: "appointment",
		resourceId: appointmentId,
		studentId: sql`(SELECT estudiante_id FROM cita WHERE id = ${appointmentId})`,
		now,
	});
	throw new AppError("NOT_FOUND");
}
