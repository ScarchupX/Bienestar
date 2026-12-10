/** Receta digital (CU-17; FR-020 a FR-023; RN12). Emitir no descuenta stock. */
import { deadlineAfter, type Prescription, type PrintablePrescription } from "@shared/clinical";
import { utcToLimaParts } from "@shared/datetime";
import { expiredMedicationMessage } from "@shared/errors";
import { CLINICAL_MESSAGES, type ConsultationInput } from "@shared/schemas/clinical";
import { sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { denyClinical, patientIdsQuery } from "./clinical-access";
import { auditStatement, auditWhere, recordAudit } from "./clinical-audit";
import { loadConsultations } from "./clinical-record";
import { allExpiredSql } from "./pharmacy";
import { clearGuardStatement, errorText, guardStatement, inList, isGuardError, runStatements, type Statement } from "./db-utils";

type Items = ConsultationInput["prescriptionItems"];

/** Los medicamentos existen y ninguno está vencido. */
export async function assertMedications(db: Db, items: Items, now: number): Promise<void> {
	if (items.length === 0) return;
	const found = await db.all<{ id: string; name: string; expired: number }>(
		sql`SELECT m.id AS id, m.name AS name, ${allExpiredSql(sql`m.id`, now)} AS expired
			FROM medicamento m WHERE m.id IN ${inList(items.map((item) => item.medicationId))}`,
	);
	items.forEach((item, index) => {
		const medication = found.find((row) => row.id === item.medicationId);
		if (!medication) {
			throw new AppError("VALIDATION_ERROR", { fields: { [`prescriptionItems.${index}.medicationId`]: CLINICAL_MESSAGES.medication } });
		}
		if (medication.expired) throw new AppError("MEDICATION_EXPIRED", { message: expiredMedicationMessage(medication.name) });
	});
}

/** Repite dentro del batch que nada de la receta venció entretanto. */
export function medicationGuard(items: Items, now: number): Statement {
	return guardStatement(
		sql`NOT EXISTS (SELECT 1 FROM medicamento m WHERE m.id IN ${inList(items.map((item) => item.medicationId))} AND ${allExpiredSql(sql`m.id`, now)})`,
	);
}

/** Número correlativo, receta, detalle y auditoría; la consulta debe existir ya en el mismo batch. */
export function issueStatements({
	id,
	consultationId,
	kind,
	requestId,
	items,
	doctorId,
	now,
}: {
	id: string;
	consultationId: string;
	kind: "primary" | "complementary";
	requestId: string | null;
	items: Items;
	doctorId: string;
	now: number;
}): Statement[] {
	const { year } = utcToLimaParts(now);
	return [
		sql`INSERT INTO contador_clinico (kind, year, last_number) VALUES ('R', ${year}, 1)
			ON CONFLICT (kind, year) DO UPDATE SET last_number = last_number + 1`,
		sql`INSERT INTO receta (id, code, consulta_id, estudiante_id, medico_id, kind, request_id, issued_at)
			SELECT ${id}, 'R-' || CAST(${year} AS INTEGER) || '-' || printf('%05d', n.last_number), k.id, k.estudiante_id, ${doctorId},
				${kind}, ${requestId}, ${now}
			FROM consulta k, contador_clinico n WHERE k.id = ${consultationId} AND n.kind = 'R' AND n.year = ${year}`,
		sql`INSERT INTO detalle_receta (receta_id, position, medicamento_id, medication_name, presentation, dose, frequency, duration, quantity)
			SELECT ${id}, j.key + 1, m.id, m.name, m.presentation, json_extract(j.value, '$.dose'), json_extract(j.value, '$.frequency'),
				json_extract(j.value, '$.duration'), CAST(json_extract(j.value, '$.quantity') AS INTEGER)
			FROM json_each(${JSON.stringify(items)}) j JOIN medicamento m ON m.id = json_extract(j.value, '$.medicationId')`,
		auditWhere(
			{
				actorId: doctorId,
				action: "prescription_issued",
				resourceType: "prescription",
				resourceId: id,
				studentId: sql`estudiante_id`,
				now,
			},
			sql`FROM receta WHERE id = ${id}`,
		),
	];
}

async function readPrescription(db: Db, consultationId: string, id: string, doctorId: string | undefined, now: number): Promise<Prescription> {
	const [consultation] = await loadConsultations(db, [consultationId], { doctorId, now });
	return consultation!.prescriptions.find((item) => item.id === id)!;
}

/** Datos de la hoja impresa (FR-023), sin diagnóstico (feature 004, FR-019c). El permiso se comprueba antes. */
export async function loadPrintable(db: Db, id: string, doctorId: string | undefined, now: number): Promise<PrintablePrescription> {
	const [found] = await db.all<{
		consultationId: string;
		fullName: string;
		studentCode: string;
		recordNumber: string;
		appointmentCode: string;
	}>(sql`
		SELECT r.consulta_id AS consultationId, u.first_names || ' ' || u.last_names AS fullName, e.student_code AS studentCode,
			h.number AS recordNumber, c.code AS appointmentCode
		FROM receta r
		JOIN consulta k ON k.id = r.consulta_id
		JOIN cita c ON c.id = k.cita_id
		JOIN usuario u ON u.id = r.estudiante_id
		JOIN estudiante e ON e.usuario_id = r.estudiante_id
		JOIN historial_clinico h ON h.estudiante_id = r.estudiante_id
		WHERE r.id = ${id}`);
	const row = found!;
	return {
		...(await readPrescription(db, row.consultationId, id, doctorId, now)),
		student: { fullName: row.fullName, studentCode: row.studentCode },
		recordNumber: row.recordNumber,
		appointmentCode: row.appointmentCode,
	};
}

/** Receta de un paciente del médico; registra el acceso antes de devolver datos (FR-029). */
export async function getDoctorPrescription(db: Db, doctorId: string, id: string, now: number): Promise<PrintablePrescription> {
	const [found] = await db.all<{ studentId: string }>(
		sql`SELECT estudiante_id AS studentId FROM receta WHERE id = ${id} AND estudiante_id IN (${patientIdsQuery(doctorId, now)})`,
	);
	if (!found) return denyClinical(db, { actorId: doctorId, resourceType: "prescription", resourceId: id, now });
	await recordAudit(db, { actorId: doctorId, action: "viewed", resourceType: "prescription", resourceId: id, studentId: found.studentId, now });
	return loadPrintable(db, id, doctorId, now);
}

export async function getMyPrescription(db: Db, studentId: string, id: string, now: number): Promise<PrintablePrescription> {
	const [found] = await db.all(sql`SELECT 1 FROM receta WHERE id = ${id} AND estudiante_id = ${studentId}`);
	if (!found) return denyClinical(db, { actorId: studentId, resourceType: "prescription", resourceId: id, now });
	return loadPrintable(db, id, undefined, now);
}

export async function issueComplementary(
	db: Db,
	{ doctorId, consultationId, requestId, items, now }: { doctorId: string; consultationId: string; requestId: string; items: Items; now: number },
): Promise<{ prescription: Prescription; created: boolean }> {
	const [consultation] = await db.all<{ registeredAt: number }>(
		sql`SELECT registered_at AS registeredAt FROM consulta WHERE id = ${consultationId} AND medico_id = ${doctorId}`,
	);
	if (!consultation) return denyClinical(db, { actorId: doctorId, resourceType: "consultation", resourceId: consultationId, now });

	const repeated = async () => {
		const [row] = await db.all<{ id: string }>(
			sql`SELECT id FROM receta WHERE request_id = ${requestId} AND consulta_id = ${consultationId}`,
		);
		return row && { prescription: await readPrescription(db, consultationId, row.id, doctorId, now), created: false };
	};
	const previous = await repeated();
	if (previous) return previous;
	if (now >= deadlineAfter(consultation.registeredAt)) throw new AppError("PRESCRIPTION_WINDOW_CLOSED");
	await assertMedications(db, items, now);

	const id = crypto.randomUUID();
	try {
		await runStatements(db, [
			medicationGuard(items, now),
			...issueStatements({ id, consultationId, kind: "complementary", requestId, items, doctorId, now }),
			sql`INSERT INTO adenda (id, consulta_id, medico_id, kind, text, created_at)
				SELECT ${crypto.randomUUID()}, consulta_id, medico_id, 'prescription_issued',
					'Receta complementaria ' || code || ' emitida.', ${now}
				FROM receta WHERE id = ${id}`,
			clearGuardStatement(),
		]);
	} catch (error) {
		// El trigger limita a 2 vigentes también si dos peticiones llegan a la vez.
		if (errorText(error).includes("PRESCRIPTION_LIMIT")) throw new AppError("PRESCRIPTION_LIMIT");
		if (isGuardError(error)) await assertMedications(db, items, now);
		const raced = await repeated();
		if (raced) return raced;
		throw error;
	}
	return { prescription: await readPrescription(db, consultationId, id, doctorId, now), created: true };
}

export async function annulPrescription(
	db: Db,
	{ doctorId, id, reason, now }: { doctorId: string; id: string; reason: string; now: number },
): Promise<Prescription> {
	const [found] = await db.all<{ consultationId: string; studentId: string; issuedAt: number; annulledAt: number | null }>(sql`
		SELECT consulta_id AS consultationId, estudiante_id AS studentId, issued_at AS issuedAt, annulled_at AS annulledAt
		FROM receta WHERE id = ${id} AND medico_id = ${doctorId}`);
	if (!found) return denyClinical(db, { actorId: doctorId, resourceType: "prescription", resourceId: id, now });
	if (found.annulledAt !== null || now >= deadlineAfter(found.issuedAt)) throw new AppError("PRESCRIPTION_NOT_ANNULLABLE");
	try {
		await runStatements(db, [
			guardStatement(sql`EXISTS (SELECT 1 FROM receta WHERE id = ${id} AND annulled_at IS NULL)`),
			sql`UPDATE receta SET annulled_at = ${now}, annul_reason = ${reason} WHERE id = ${id}`,
			sql`INSERT INTO adenda (id, consulta_id, medico_id, kind, text, created_at)
				SELECT ${crypto.randomUUID()}, consulta_id, medico_id, 'prescription_annulled',
					'Receta ' || code || ' anulada. Motivo: ' || annul_reason, ${now}
				FROM receta WHERE id = ${id}`,
			auditStatement({
				actorId: doctorId,
				action: "prescription_annulled",
				resourceType: "prescription",
				resourceId: id,
				studentId: found.studentId,
				now,
			}),
			clearGuardStatement(),
		]);
	} catch (error) {
		// Se entregó en la farmacia: el trigger impide anularla (feature 004, FR-019a).
		if (errorText(error).includes("PRESCRIPTION_DISPENSED")) throw new AppError("PRESCRIPTION_DISPENSED");
		if (isGuardError(error)) throw new AppError("PRESCRIPTION_NOT_ANNULLABLE");
		throw error;
	}
	return readPrescription(db, found.consultationId, id, doctorId, now);
}
