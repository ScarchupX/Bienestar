/** Pacientes de un médico: búsqueda e historial (CU-13; FR-028, FR-029). */
import type { ClinicalRecord, Patient } from "@shared/clinical";
import { normalizeSearchTerm } from "@shared/search";
import { sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { denyClinical, isPatientOf, patientIdsQuery } from "./clinical-access";
import { recordAudit } from "./clinical-audit";
import { getRecord, loadPatients } from "./clinical-record";

export async function searchPatients(db: Db, doctorId: string, term: string, now: number): Promise<{ items: Patient[] }> {
	// Cada palabra debe aparecer en el nombre o en el código; `instr` no interpreta comodines.
	const words = normalizeSearchTerm(term).split(" ").filter(Boolean);
	const matches = words.map((word) => sql` AND (instr(u.search_text, ${word}) > 0 OR instr(e.student_code, ${word}) > 0)`);
	// Parte de los pacientes del médico: nunca recorre todas las cuentas (research R3).
	return { items: await loadPatients(db, sql`u.id IN (${patientIdsQuery(doctorId, now)})${sql.join(matches, sql``)}`) };
}

export async function getPatientRecord(
	db: Db,
	{ doctorId, studentId, page, now }: { doctorId: string; studentId: string; page: number; now: number },
): Promise<ClinicalRecord> {
	const entry = { actorId: doctorId, resourceType: "record" as const, resourceId: studentId, now };
	if (!(await isPatientOf(db, doctorId, studentId, now))) return denyClinical(db, entry);
	// Antes de leer: si el acceso no queda registrado, no se entregan datos (FR-029).
	await recordAudit(db, { ...entry, action: "viewed", studentId });
	return getRecord(db, studentId, { page, doctorId, now });
}
