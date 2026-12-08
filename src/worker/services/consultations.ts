/** Guardar Consulta, catálogos y constancia (CU-12, CU-14; FR-012, FR-017, FR-018, FR-023a). */
import {
	type Addendum,
	isLateRecord,
	restEndsAt,
	type ClinicalCatalogs,
	type Consultation,
	type PrintableCertificate,
	type SavedConsultation,
} from "@shared/clinical";
import { utcToLimaParts } from "@shared/datetime";
import { CLINICAL_MESSAGES, type ConsultationInput } from "@shared/schemas/clinical";
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { denyClinical, patientIdsQuery } from "./clinical-access";
import { auditStatement, recordAudit } from "./clinical-audit";
import { loadConsultations } from "./clinical-record";
import { clearGuardStatement, guardStatement, isGuardError, runStatements, type Statement } from "./db-utils";
import { assertCanAttend, findDraft, findOwnAttention } from "./drafts";
import { allExpiredSql, availableSql } from "./pharmacy";
import { assertMedications, issueStatements, medicationGuard } from "./prescriptions";

export async function getClinicalCatalogs(db: Db, now: number): Promise<ClinicalCatalogs> {
	const diagnoses = await db.all<ClinicalCatalogs["diagnoses"][number]>(
		sql`SELECT code, description FROM codigo_cie10 ORDER BY code`,
	);
	const medications = await db.all<{ id: string; name: string; presentation: string; lowStock: number; expired: number }>(sql`
		SELECT m.id AS id, m.name AS name, m.presentation AS presentation,
			${availableSql(sql`m.id`, now)} <= m.min_stock AS lowStock, ${allExpiredSql(sql`m.id`, now)} AS expired
		FROM medicamento m ORDER BY m.name, m.presentation`);
	return {
		diagnoses,
		medications: medications.map((item) => ({ ...item, lowStock: item.lowStock === 1, expired: item.expired === 1 })),
	};
}

interface SaveRequest {
	doctorId: string;
	appointmentId: string;
	input: ConsultationInput;
	draftVersion: number;
	editorId: string;
	now: number;
}

async function assertCanSave(db: Db, request: SaveRequest) {
	const appointment = await findOwnAttention(db, request.doctorId, request.appointmentId, request.now);
	assertCanAttend(appointment);
	const draft = await findDraft(db, request.appointmentId);
	if (draft && draft.version !== request.draftVersion && draft.editorId !== request.editorId) throw new AppError("DRAFT_STALE");
	return appointment;
}

async function assertKnownCodes(db: Db, input: ConsultationInput): Promise<void> {
	const chosen = [
		["primaryDiagnosis.code", input.primaryDiagnosis.code],
		["secondaryDiagnosis.code", input.secondaryDiagnosis?.code],
	].filter((entry): entry is [string, string] => Boolean(entry[1]));
	const known = await db.all<{ code: string }>(
		sql`SELECT code FROM codigo_cie10 WHERE code IN (SELECT value FROM json_each(${JSON.stringify(chosen.map(([, code]) => code))}))`,
	);
	const fields = Object.fromEntries(
		chosen.filter(([, code]) => !known.some((item) => item.code === code)).map(([field]) => [field, CLINICAL_MESSAGES.unknownCode]),
	);
	if (Object.keys(fields).length) throw new AppError("VALIDATION_ERROR", { fields });
}

const tenths = (value: number | null | undefined) => (value == null ? null : Math.round(value * 10));

export async function saveConsultation(db: Db, request: SaveRequest): Promise<SavedConsultation> {
	const { doctorId, appointmentId, input, draftVersion, editorId, now } = request;
	const appointment = await assertCanSave(db, request);
	await assertKnownCodes(db, input);
	const items = input.prescriptionItems;
	await assertMedications(db, items, now);
	const prescriptionId = items.length ? crypto.randomUUID() : null;

	const consultationId = crypto.randomUUID();
	const certificateId = input.restCertificate ? crypto.randomUUID() : null;
	const { year } = utcToLimaParts(now);
	const vitals = input.vitals;
	const entry = { actorId: doctorId, studentId: appointment.studentId, now };
	const diagnoses = [
		{ rank: "primary", ...input.primaryDiagnosis },
		...(input.secondaryDiagnosis ? [{ rank: "secondary", ...input.secondaryDiagnosis }] : []),
	];

	const statements: Statement[] = [
		// La guarda repite dentro del batch todo lo comprobado antes: otra petición pudo adelantarse.
		guardStatement(sql`EXISTS (
			SELECT 1 FROM cita c JOIN usuario u ON u.id = c.medico_id
			WHERE c.id = ${appointmentId} AND c.medico_id = ${doctorId} AND c.status = 'scheduled' AND c.arrived_at IS NOT NULL
				AND u.status = 'active'
				AND NOT EXISTS (SELECT 1 FROM consulta k WHERE k.cita_id = c.id)
				AND NOT EXISTS (SELECT 1 FROM borrador_consulta b
					WHERE b.cita_id = c.id AND b.version <> ${draftVersion} AND b.editor_id <> ${editorId}))`),
		sql`INSERT INTO consulta (id, cita_id, estudiante_id, medico_id, appointment_starts_at, registered_at, late_record,
				symptoms, physical_exam, observations)
			SELECT ${consultationId}, id, estudiante_id, medico_id, starts_at, ${now}, ${isLateRecord(appointment.startsAt, now) ? 1 : 0},
				${input.symptoms}, ${input.physicalExam}, ${input.observations}
			FROM cita WHERE id = ${appointmentId}`,
		sql`INSERT INTO diagnostico (consulta_id, rank, code, description, type)
			SELECT ${consultationId}, json_extract(j.value, '$.rank'), d.code, d.description, json_extract(j.value, '$.type')
			FROM json_each(${JSON.stringify(diagnoses)}) j JOIN codigo_cie10 d ON d.code = json_extract(j.value, '$.code')`,
	];
	if (Object.values(vitals).some((value) => value != null)) {
		statements.push(sql`INSERT INTO signos_vitales (consulta_id, bp_systolic, bp_diastolic, heart_rate, respiratory_rate,
				temperature_tenths, oxygen_saturation, weight_tenths, height_cm)
			VALUES (${consultationId}, ${vitals.bpSystolic ?? null}, ${vitals.bpDiastolic ?? null}, ${vitals.heartRate ?? null},
				${vitals.respiratoryRate ?? null}, ${tenths(vitals.temperature)}, ${vitals.oxygenSaturation ?? null},
				${tenths(vitals.weight)}, ${vitals.height ?? null})`);
	}
	if (input.instructions || input.treatmentDays) {
		statements.push(sql`INSERT INTO tratamiento (consulta_id, instructions, duration_days)
			VALUES (${consultationId}, ${input.instructions}, ${input.treatmentDays ?? null})`);
	}
	if (prescriptionId) {
		statements.push(
			medicationGuard(items, now),
			...issueStatements({ id: prescriptionId, consultationId, kind: "primary", requestId: null, items, doctorId, now }),
		);
	}
	if (certificateId) {
		statements.push(
			sql`INSERT INTO contador_clinico (kind, year, last_number) VALUES ('DM', ${year}, 1)
				ON CONFLICT (kind, year) DO UPDATE SET last_number = last_number + 1`,
			sql`INSERT INTO descanso_medico (id, code, consulta_id, starts_at, ends_at, issued_at)
				SELECT ${certificateId}, 'DM-' || CAST(${year} AS INTEGER) || '-' || printf('%05d', last_number), ${consultationId},
					${appointment.startsAt}, ${restEndsAt(appointment.startsAt)}, ${now}
				FROM contador_clinico WHERE kind = 'DM' AND year = ${year}`,
		);
	}
	statements.push(
		sql`UPDATE cita SET status = 'attended', version = version + 1, updated_at = ${now} WHERE id = ${appointmentId}`,
		sql`DELETE FROM borrador_consulta WHERE cita_id = ${appointmentId}`,
		auditStatement({ ...entry, action: "consultation_saved", resourceType: "consultation", resourceId: consultationId }),
	);
	if (certificateId) {
		statements.push(auditStatement({ ...entry, action: "certificate_issued", resourceType: "certificate", resourceId: certificateId }));
	}
	statements.push(clearGuardStatement());

	try {
		await runStatements(db, statements);
	} catch (error) {
		// Si la guarda falló, las comprobaciones explican por qué.
		if (isGuardError(error)) {
			await assertCanSave(db, request);
			await assertMedications(db, items, now);
		}
		throw error;
	}

	let restCertificate: SavedConsultation["restCertificate"] = null;
	if (certificateId) {
		const [row] = await db.all<{ code: string }>(sql`SELECT code FROM descanso_medico WHERE id = ${certificateId}`);
		restCertificate = { id: certificateId, code: row!.code };
	}
	let prescription: SavedConsultation["prescription"] = null;
	if (prescriptionId) {
		const [row] = await db.all<{ code: string }>(sql`SELECT code FROM receta WHERE id = ${prescriptionId}`);
		prescription = { id: prescriptionId, code: row!.code };
	}
	return { consultationId, prescription, restCertificate };
}

/** Consulta de un paciente del médico; registra el acceso antes de devolver datos (FR-029). */
export async function getDoctorConsultation(db: Db, doctorId: string, id: string, now: number): Promise<Consultation> {
	const [found] = await db.all<{ studentId: string }>(
		sql`SELECT estudiante_id AS studentId FROM consulta WHERE id = ${id} AND estudiante_id IN (${patientIdsQuery(doctorId, now)})`,
	);
	if (!found) return denyClinical(db, { actorId: doctorId, resourceType: "consultation", resourceId: id, now });
	await recordAudit(db, { actorId: doctorId, action: "viewed", resourceType: "consultation", resourceId: id, studentId: found.studentId, now });
	const [consultation] = await loadConsultations(db, [id], { doctorId, now });
	return consultation!;
}

/** Datos de la constancia sin nada clínico (FR-023a), solo si cumple la condición de acceso (alias `k`). */
async function loadCertificate(db: Db, id: string, access: SQL) {
	const [found] = await db.all<{
		code: string;
		issuedAt: number;
		startsAt: number;
		endsAt: number;
		studentId: string;
		studentName: string;
		studentCode: string;
		doctorName: string;
		specialty: string;
		licenseNumber: string;
	}>(sql`
		SELECT d.code AS code, d.issued_at AS issuedAt, d.starts_at AS startsAt, d.ends_at AS endsAt,
			k.estudiante_id AS studentId, s.first_names || ' ' || s.last_names AS studentName, e.student_code AS studentCode,
			m.first_names || ' ' || m.last_names AS doctorName, p.name AS specialty, x.cmp AS licenseNumber
		FROM descanso_medico d
		JOIN consulta k ON k.id = d.consulta_id
		JOIN cita c ON c.id = k.cita_id
		JOIN especialidad p ON p.id = c.especialidad_id
		JOIN usuario s ON s.id = k.estudiante_id
		JOIN estudiante e ON e.usuario_id = k.estudiante_id
		JOIN usuario m ON m.id = k.medico_id
		JOIN medico x ON x.usuario_id = k.medico_id
		WHERE d.id = ${id} AND ${access}`);
	if (!found) return null;
	const certificate: PrintableCertificate = {
		id,
		code: found.code,
		issuedAt: found.issuedAt,
		startsAt: found.startsAt,
		endsAt: found.endsAt,
		student: { fullName: found.studentName, studentCode: found.studentCode },
		doctor: { fullName: found.doctorName, specialty: found.specialty, licenseNumber: found.licenseNumber },
	};
	return { certificate, studentId: found.studentId };
}

/** Constancia de un paciente del médico; registra el acceso (FR-029). */
export async function getDoctorCertificate(db: Db, doctorId: string, id: string, now: number): Promise<PrintableCertificate> {
	const found = await loadCertificate(db, id, sql`k.estudiante_id IN (${patientIdsQuery(doctorId, now)})`);
	if (!found) return denyClinical(db, { actorId: doctorId, resourceType: "certificate", resourceId: id, now });
	await recordAudit(db, { actorId: doctorId, action: "viewed", resourceType: "certificate", resourceId: id, studentId: found.studentId, now });
	return found.certificate;
}

export async function getMyCertificate(db: Db, studentId: string, id: string, now: number): Promise<PrintableCertificate> {
	const found = await loadCertificate(db, id, sql`k.estudiante_id = ${studentId}`);
	return found?.certificate ?? denyClinical(db, { actorId: studentId, resourceType: "certificate", resourceId: id, now });
}

/** Nota posterior en una consulta propia; la consulta no cambia (FR-019, FR-034). */
export async function addAddendum(
	db: Db,
	{ doctorId, consultationId, text, now }: { doctorId: string; consultationId: string; text: string; now: number },
): Promise<Addendum> {
	const entry = { actorId: doctorId, resourceType: "consultation" as const, resourceId: consultationId, now };
	const [found] = await db.all<{ studentId: string; authorName: string }>(sql`
		SELECT k.estudiante_id AS studentId, u.first_names || ' ' || u.last_names AS authorName
		FROM consulta k JOIN usuario u ON u.id = k.medico_id
		WHERE k.id = ${consultationId} AND k.medico_id = ${doctorId}`);
	if (!found) return denyClinical(db, entry);
	const id = crypto.randomUUID();
	await runStatements(db, [
		sql`INSERT INTO adenda (id, consulta_id, medico_id, kind, text, created_at)
			VALUES (${id}, ${consultationId}, ${doctorId}, 'manual', ${text}, ${now})`,
		auditStatement({ ...entry, action: "addendum_added", studentId: found.studentId }),
	]);
	return { id, text, authorName: found.authorName, createdAt: now, kind: "manual" };
}
