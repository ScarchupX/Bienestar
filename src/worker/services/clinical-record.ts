/** Lectura de consultas con todos sus datos (FR-019, FR-029; la usan la vista de una consulta y el historial). */
import { dispenseStatusOf,
	deadlineAfter,
	type Addendum,
	type AntecedentFields,
	type Antecedents,
	type ClinicalRecord,
	type CodeRef,
	type Consultation,
	type Patient,
	type Prescription,
	type DiagnosisType,
	type PrescriptionItem,
	type PrescriptionKind,
	type PrintDoctor,
	type Vitals,
} from "@shared/clinical";
import { initialsOf } from "@shared/roles";
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { denyClinical, isPatientOf } from "./clinical-access";
import { auditStatement } from "./clinical-audit";
import { clearGuardStatement, guardStatement, inList, isGuardError, runStatements } from "./db-utils";
import { deliveredSql } from "./dispensing";

interface Header {
	id: string;
	appointmentCode: string;
	specialty: string;
	doctorId: string;
	doctorName: string;
	licenseNumber: string;
	startsAt: number;
	registeredAt: number;
	lateRecord: number;
	symptoms: string;
	physicalExam: string | null;
	observations: string;
}

function groupBy<T extends Record<K, string>, K extends keyof T>(rows: T[], key: K): Map<string, T[]> {
	const groups = new Map<string, T[]>();
	for (const row of rows) groups.set(row[key], [...(groups.get(row[key]) ?? []), row]);
	return groups;
}

/**
 * Consultas por id, de la más reciente a la más antigua, con un número fijo de consultas a la base.
 * `doctorId` es quien mira, si es médico: de él dependen las acciones disponibles.
 */
export async function loadConsultations(db: Db, ids: string[], { doctorId, now }: { doctorId?: string; now: number }): Promise<Consultation[]> {
	if (ids.length === 0) return [];
	const list = inList(ids);
	const all = <T>(query: SQL) => db.all<T>(query);
	const [headers, vitals, diagnoses, treatments, prescriptions, items, certificates, addenda] = await Promise.all([
		all<Header>(sql`
			SELECT k.id AS id, c.code AS appointmentCode, p.name AS specialty, k.medico_id AS doctorId,
				u.first_names || ' ' || u.last_names AS doctorName, m.cmp AS licenseNumber, k.appointment_starts_at AS startsAt,
				k.registered_at AS registeredAt, k.late_record AS lateRecord, k.symptoms AS symptoms,
				k.physical_exam AS physicalExam, k.observations AS observations
			FROM consulta k
			JOIN cita c ON c.id = k.cita_id
			JOIN especialidad p ON p.id = c.especialidad_id
			JOIN usuario u ON u.id = k.medico_id
			JOIN medico m ON m.usuario_id = k.medico_id
			WHERE k.id IN ${list}
			ORDER BY k.appointment_starts_at DESC, k.registered_at DESC`),
		all<Required<Vitals> & { consultationId: string }>(sql`
			SELECT consulta_id AS consultationId, bp_systolic AS bpSystolic, bp_diastolic AS bpDiastolic, heart_rate AS heartRate,
				respiratory_rate AS respiratoryRate, temperature_tenths / 10.0 AS temperature, oxygen_saturation AS oxygenSaturation,
				weight_tenths / 10.0 AS weight, height_cm AS height
			FROM signos_vitales WHERE consulta_id IN ${list}`),
		all<{ consultationId: string; rank: "primary" | "secondary"; code: string; description: string; type: DiagnosisType }>(sql`
			SELECT consulta_id AS consultationId, rank, code, description, type FROM diagnostico
			WHERE consulta_id IN ${list} ORDER BY rank`),
		all<{ consultationId: string; instructions: string | null; days: number | null }>(sql`
			SELECT consulta_id AS consultationId, instructions, duration_days AS days FROM tratamiento WHERE consulta_id IN ${list}`),
		all<{
			id: string;
			consultationId: string;
			code: string;
			kind: PrescriptionKind;
			issuedAt: number;
			annulledAt: number | null;
			annulReason: string | null;
			doctorId: string;
			fullName: string;
			licenseNumber: string;
			specialty: string;
		}>(sql`
			SELECT r.id AS id, r.consulta_id AS consultationId, r.code AS code, r.kind AS kind, r.issued_at AS issuedAt,
				r.annulled_at AS annulledAt, r.annul_reason AS annulReason, r.medico_id AS doctorId,
				u.first_names || ' ' || u.last_names AS fullName, m.cmp AS licenseNumber, p.name AS specialty
			FROM receta r
			JOIN consulta k ON k.id = r.consulta_id
			JOIN cita c ON c.id = k.cita_id
			JOIN especialidad p ON p.id = c.especialidad_id
			JOIN usuario u ON u.id = r.medico_id
			JOIN medico m ON m.usuario_id = r.medico_id
			WHERE r.consulta_id IN ${list}
			ORDER BY r.issued_at, r.code`),
		all<PrescriptionItem & { prescriptionId: string; delivered: number }>(sql`
			SELECT d.receta_id AS prescriptionId, d.medicamento_id AS medicationId, d.medication_name AS name,
				d.presentation AS presentation, d.dose AS dose, d.frequency AS frequency, d.duration AS duration, d.quantity AS quantity,
				${deliveredSql(sql`d.receta_id`, sql`d.position`)} AS delivered
			FROM detalle_receta d JOIN receta r ON r.id = d.receta_id
			WHERE r.consulta_id IN ${list} ORDER BY d.receta_id, d.position`),
		all<CodeRef & { consultationId: string }>(
			sql`SELECT consulta_id AS consultationId, id, code FROM descanso_medico WHERE consulta_id IN ${list}`,
		),
		all<Addendum & { consultationId: string }>(sql`
			SELECT a.consulta_id AS consultationId, a.id AS id, a.text AS text, u.first_names || ' ' || u.last_names AS authorName,
				a.created_at AS createdAt, a.kind AS kind
			FROM adenda a JOIN usuario u ON u.id = a.medico_id
			WHERE a.consulta_id IN ${list} ORDER BY a.created_at, a.rowid`),
	]);

	const vitalsBy = groupBy(vitals, "consultationId");
	const diagnosesBy = groupBy(diagnoses, "consultationId");
	const treatmentBy = groupBy(treatments, "consultationId");
	const prescriptionsBy = groupBy(prescriptions, "consultationId");
	const itemsBy = groupBy(items, "prescriptionId");
	const certificateBy = groupBy(certificates, "consultationId");
	const addendaBy = groupBy(addenda, "consultationId");

	return headers.map(({ id, doctorId: author, doctorName, licenseNumber, lateRecord, ...header }) => {
		const own = author === doctorId;
		const issued = prescriptionsBy.get(id) ?? [];
		const activeComplementary = issued.filter((item) => item.kind === "complementary" && item.annulledAt === null).length;
		const certificate = certificateBy.get(id)?.[0];
		const vital = vitalsBy.get(id)?.[0];
		return {
			id,
			...header,
			doctor: { fullName: doctorName, licenseNumber },
			lateRecord: lateRecord === 1,
			vitals: vital ? (Object.fromEntries(Object.entries(vital).filter(([key]) => key !== "consultationId")) as Vitals) : null,
			diagnoses: (diagnosesBy.get(id) ?? []).map(({ rank, code, description, type }) => ({ rank, code, description, type })),
			instructions: treatmentBy.get(id)?.[0]?.instructions ?? null,
			treatmentDays: treatmentBy.get(id)?.[0]?.days ?? null,
			prescriptions: issued.map((item) => ({
				id: item.id,
				code: item.code,
				kind: item.kind,
				issuedAt: item.issuedAt,
				doctor: { fullName: item.fullName, specialty: item.specialty, licenseNumber: item.licenseNumber } satisfies PrintDoctor,
				items: (itemsBy.get(item.id) ?? []).map(({ medicationId, name, presentation, dose, frequency, duration, quantity }) => ({
					medicationId,
					name,
					presentation,
					dose,
					frequency,
					duration,
					quantity,
				})),
				annulment: item.annulledAt === null ? null : { at: item.annulledAt, reason: item.annulReason! },
				// Con entregas ya no se anula (feature 004, FR-019a).
				canAnnul:
					item.doctorId === doctorId &&
					item.annulledAt === null &&
					now < deadlineAfter(item.issuedAt) &&
					dispenseStatusOf(itemsBy.get(item.id) ?? []) === "pending",
				dispenseStatus: dispenseStatusOf(itemsBy.get(item.id) ?? []),
			})),
			restCertificate: certificate ? { id: certificate.id, code: certificate.code } : null,
			addenda: (addendaBy.get(id) ?? []).map(({ id: addendumId, text, authorName, createdAt, kind }) => ({
				id: addendumId,
				text,
				authorName,
				createdAt,
				kind,
			})),
			actions: {
				canAddAddendum: own,
				canAddPrescription: own && now < deadlineAfter(header.registeredAt) && activeComplementary < 2,
			},
		};
	});
}

const PAGE_SIZE = 10;

/** Tarjeta del paciente; todos los estudiantes tienen historial desde su alta (FR-024). */
export async function loadPatients(db: Db, condition: SQL /* alias u, e */, limit = 20): Promise<Patient[]> {
	const rows = await db.all<Omit<Patient, "fullName" | "initials"> & { firstNames: string; lastNames: string }>(sql`
		SELECT u.id AS id, u.first_names AS firstNames, u.last_names AS lastNames, e.student_code AS studentCode,
			p.name AS school, h.number AS recordNumber
		FROM usuario u
		JOIN estudiante e ON e.usuario_id = u.id
		JOIN escuela_profesional p ON p.id = e.escuela_profesional_id
		JOIN historial_clinico h ON h.estudiante_id = u.id
		WHERE ${condition}
		ORDER BY u.last_names, u.first_names LIMIT ${limit}`);
	return rows.map(({ firstNames, lastNames, ...row }) => ({
		...row,
		fullName: `${firstNames} ${lastNames}`,
		initials: initialsOf(firstNames, lastNames),
	}));
}

export async function loadAntecedents(db: Db, studentId: string): Promise<Antecedents> {
	const [row] = await db.all<Antecedents>(sql`
		SELECT a.blood_type AS bloodType, a.allergies AS allergies, a.clinical_risk AS clinicalRisk, a.risk_note AS riskNote,
			a.vaccination AS vaccination, a.vaccination_note AS vaccinationNote, a.version AS version, a.updated_at AS updatedAt,
			u.first_names || ' ' || u.last_names AS updatedByName
		FROM antecedente a LEFT JOIN usuario u ON u.id = a.updated_by
		WHERE a.estudiante_id = ${studentId}`);
	return row!;
}

/** Historial de un estudiante: 10 atenciones por página (FR-027, FR-030). El permiso se comprueba antes. */
export async function getRecord(
	db: Db,
	studentId: string,
	{ page, doctorId, now }: { page: number; doctorId?: string; now: number },
): Promise<ClinicalRecord> {
	const [[patient], antecedents, [counts], ids] = await Promise.all([
		loadPatients(db, sql`u.id = ${studentId}`),
		loadAntecedents(db, studentId),
		db.all<{ consultations: number; prescriptions: number }>(sql`
			SELECT (SELECT count(*) FROM consulta WHERE estudiante_id = ${studentId}) AS consultations,
				(SELECT count(*) FROM receta WHERE estudiante_id = ${studentId}) AS prescriptions`),
		db.all<{ id: string }>(sql`
			SELECT id FROM consulta WHERE estudiante_id = ${studentId}
			ORDER BY appointment_starts_at DESC, registered_at DESC LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`),
	]);
	const total = counts!.consultations;
	return {
		patient: patient!,
		antecedents,
		counts: counts!,
		consultations: await loadConsultations(
			db,
			ids.map((row) => row.id),
			{ doctorId, now },
		),
		meta: { page, pageSize: PAGE_SIZE, total, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) },
	};
}

/** Recetas del estudiante, de la más reciente a la más antigua (FR-031). */
export async function listPrescriptions(db: Db, studentId: string, now: number): Promise<{ items: Prescription[] }> {
	// shortcut: lee las consultas completas de sus recetas, separar la lectura si un estudiante acumula cientos
	const ids = await db.all<{ id: string }>(sql`SELECT DISTINCT consulta_id AS id FROM receta WHERE estudiante_id = ${studentId}`);
	const consultations = await loadConsultations(
		db,
		ids.map((row) => row.id),
		{ now },
	);
	return {
		items: consultations
			.flatMap((consultation) => consultation.prescriptions)
			.sort((a, b) => b.issuedAt - a.issuedAt || b.code.localeCompare(a.code)),
	};
}

const ANTECEDENT_KEYS = ["bloodType", "allergies", "clinicalRisk", "riskNote", "vaccination", "vaccinationNote"] as const;

/** Cambia los antecedentes de un paciente; cada campo modificado queda auditado (FR-025, FR-026). */
export async function updateAntecedents(
	db: Db,
	{ doctorId, studentId, version, fields, now }: { doctorId: string; studentId: string; version: number; fields: AntecedentFields; now: number },
): Promise<Antecedents> {
	const entry = { actorId: doctorId, resourceType: "antecedent" as const, resourceId: studentId, now };
	if (!(await isPatientOf(db, doctorId, studentId, now))) return denyClinical(db, entry);
	const current = await loadAntecedents(db, studentId);
	if (current.version !== version) throw new AppError("ANTECEDENTS_CHANGED");
	const changed = ANTECEDENT_KEYS.filter((key) => current[key] !== fields[key]);
	if (changed.length === 0) return current;
	try {
		await runStatements(db, [
			guardStatement(sql`EXISTS (SELECT 1 FROM antecedente WHERE estudiante_id = ${studentId} AND version = ${version})`),
			sql`UPDATE antecedente SET blood_type = ${fields.bloodType}, allergies = ${fields.allergies},
				clinical_risk = ${fields.clinicalRisk}, risk_note = ${fields.riskNote}, vaccination = ${fields.vaccination},
				vaccination_note = ${fields.vaccinationNote}, version = version + 1, updated_at = ${now}, updated_by = ${doctorId}
				WHERE estudiante_id = ${studentId}`,
			...changed.map((field) =>
				auditStatement({ ...entry, action: "antecedent_changed", studentId, field, oldValue: current[field], newValue: fields[field] }),
			),
			clearGuardStatement(),
		]);
	} catch (error) {
		if (isGuardError(error)) throw new AppError("ANTECEDENTS_CHANGED");
		throw error;
	}
	return loadAntecedents(db, studentId);
}
