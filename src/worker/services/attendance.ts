/**
 * Llegada e inasistencia (FR-003 a FR-005a; RN06, RN09). Cada operación es un `UPDATE` condicionado
 * por médico, estado y plazo, con su auditoría en el mismo batch.
 */
import { limaDateOf, NO_SHOW_TOLERANCE_MS, noShowAllowedAt, type DoctorAppointment } from "@shared/clinical";
import { addLimaDays, limaToUtc } from "@shared/datetime";
import { noShowTooEarlyMessage, type ErrorCode } from "@shared/errors";
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { doctorMarkStatements, doctorUndoStatements, recordWindowStart } from "./absences";
import { doctorAppointments } from "./agenda";
import { auditWhere, type AuditAction } from "./clinical-audit";
import { runStatements } from "./db-utils";

export type AttendanceAction = "arrival" | "undoArrival" | "noShow" | "undoNoShow";

interface Change {
	action: AuditAction;
	error: ErrorCode;
	condition: SQL;
	set: SQL;
}

function changeFor(kind: AttendanceAction, now: number): Change {
	const today = limaDateOf(now);
	const todayStart = limaToUtc(today);
	const tomorrow = limaToUtc(addLimaDays(today, 1));
	switch (kind) {
		case "arrival":
			return {
				action: "arrival_marked",
				error: "ARRIVAL_NOT_ALLOWED",
				condition: sql`status = 'scheduled' AND arrived_at IS NULL
					AND starts_at >= ${recordWindowStart(now)} AND starts_at < ${tomorrow}`,
				set: sql`arrived_at = ${now}, arrival_late = (starts_at < ${todayStart})`,
			};
		case "undoArrival":
			return {
				action: "arrival_undone",
				error: "ARRIVAL_UNDO_NOT_ALLOWED",
				condition: sql`status = 'scheduled' AND arrived_at >= ${todayStart} AND arrived_at < ${tomorrow}
					AND NOT EXISTS (SELECT 1 FROM consulta k WHERE k.cita_id = cita.id)`,
				set: sql`arrived_at = NULL, arrival_late = 0`,
			};
		case "noShow":
			return {
				action: "no_show_marked",
				error: "NO_SHOW_NOT_ALLOWED",
				condition: sql`status = 'scheduled' AND arrived_at IS NULL AND starts_at <= ${now - NO_SHOW_TOLERANCE_MS}
					AND starts_at >= ${recordWindowStart(now)}`,
				set: sql`status = 'no_show', no_show_at = ${now}`,
			};
		case "undoNoShow":
			return {
				action: "no_show_undone",
				error: "NO_SHOW_UNDO_NOT_ALLOWED",
				condition: sql`status = 'no_show' AND no_show_at >= ${todayStart} AND no_show_at < ${tomorrow}
					AND NOT EXISTS (SELECT 1 FROM inasistencia i WHERE i.cita_id = cita.id AND i.origin = 'system')`,
				set: sql`status = 'scheduled', no_show_at = NULL`,
			};
	}
}

export async function changeAttendance(
	db: Db,
	{ doctorId, appointmentId, kind, now }: { doctorId: string; appointmentId: string; kind: AttendanceAction; now: number },
): Promise<DoctorAppointment> {
	const load = async () => (await doctorAppointments(db, doctorId, sql`c.id = ${appointmentId}`, now))[0];
	const change = changeFor(kind, now);
	const where = sql`cita.id = ${appointmentId} AND cita.medico_id = ${doctorId} AND ${change.condition}`;
	const entry = { actorId: doctorId, action: change.action, resourceType: "appointment" as const, resourceId: appointmentId, now };
	const absenceStatements =
		kind === "noShow"
			? doctorMarkStatements(appointmentId, doctorId, now)
			: kind === "undoNoShow"
				? doctorUndoStatements(appointmentId, doctorId, now)
				: [];
	const [, update] = await runStatements(db, [
		auditWhere({ ...entry, studentId: sql`cita.estudiante_id` }, sql`FROM cita WHERE ${where}`),
		// `updated_at` lo usa el trigger de RN07.
		sql`UPDATE cita SET ${change.set}, version = version + 1, updated_at = ${now} WHERE ${where}`,
		...absenceStatements,
	]);
	const current = await load();
	// Una cita ajena responde igual que una que no existe.
	if (!current) throw new AppError("NOT_FOUND");
	if (update?.meta.changes) return current;
	const allowedAt = noShowAllowedAt(current.startsAt);
	if (kind === "noShow" && current.status === "scheduled" && current.arrivedAt === null && now < allowedAt) {
		throw new AppError("NO_SHOW_TOO_EARLY", { message: noShowTooEarlyMessage(allowedAt) });
	}
	throw new AppError(change.error);
}
