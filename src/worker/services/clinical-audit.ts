/** Auditoría clínica de solo inserción (research R4; FR-029, FR-034). */
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";

export type AuditAction =
	| "arrival_marked"
	| "arrival_undone"
	| "arrival_removed"
	| "no_show_marked"
	| "no_show_undone"
	| "consultation_saved"
	| "prescription_issued"
	| "prescription_annulled"
	| "certificate_issued"
	| "antecedent_changed"
	| "addendum_added"
	| "viewed"
	| "denied";

export type AuditResource =
	| "appointment"
	| "record"
	| "consultation"
	| "prescription"
	| "certificate"
	| "antecedent"
	| "patients"
	| "catalog";

export interface AuditEntry {
	actorId: string;
	action: AuditAction;
	resourceType: AuditResource;
	resourceId?: string | null;
	/** Texto o subconsulta; nulo si no se conoce. */
	studentId?: string | SQL | null;
	field?: string;
	oldValue?: string | null;
	newValue?: string | null;
	now: number;
}

const COLUMNS = sql`INSERT INTO auditoria_clinica
	(id, occurred_at, actor_id, action, estudiante_id, resource_type, resource_id, field, old_value, new_value)`;

function values(entry: AuditEntry): SQL {
	return sql`lower(hex(randomblob(16))), ${entry.now}, ${entry.actorId}, ${entry.action}, ${entry.studentId ?? null},
		${entry.resourceType}, ${entry.resourceId ?? null}, ${entry.field ?? null}, ${entry.oldValue ?? null}, ${entry.newValue ?? null}`;
}

/** Sentencia para el mismo batch que el cambio que describe. */
export function auditStatement(entry: AuditEntry): SQL {
	return sql`${COLUMNS} SELECT ${values(entry)}`;
}

/** Igual, pero solo si la condición se cumple dentro del batch. */
export function auditWhere(entry: AuditEntry, from: SQL): SQL {
	return sql`${COLUMNS} SELECT ${values(entry)} ${from}`;
}

export async function recordAudit(db: Db, entry: AuditEntry): Promise<void> {
	await db.run(auditStatement(entry));
}
