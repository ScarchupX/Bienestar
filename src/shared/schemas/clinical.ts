/** Validaciones clínicas compartidas por la API y la interfaz (FR-009 a FR-025). */
import { z } from "zod";
import { BLOOD_TYPES, ITEM_LIMIT, TEXT_LIMIT, VITAL_FIELDS, type VitalKey } from "../clinical";
import { idSchema } from "./common";
import { dateSchema } from "./schedules";

export const CLINICAL_MESSAGES = {
	symptoms: "Ingresa el motivo de consulta y los síntomas.",
	observations: "Ingresa las observaciones y recomendaciones.",
	primaryDiagnosis: "Selecciona el diagnóstico principal (CIE-10)",
	diagnosisType: "Indica si es presuntivo o definitivo.",
	sameDiagnosis: "El diagnóstico secundario debe ser distinto del principal.",
	instructions: "Faltan las indicaciones del tratamiento",
	missing: "Faltan completar síntomas u observaciones",
	tooLong: "El texto supera el máximo permitido.",
	bloodPressure: "Registra ambas presiones, o ninguna.",
	bloodPressureOrder: "La presión sistólica debe ser mayor que la diastólica.",
	treatmentDays: "La duración debe ser un número entero de 1 a 365 días.",
	medication: "Elige un medicamento del catálogo.",
	repeatedMedication: "Ese medicamento ya está en la receta; edita el ítem existente.",
	itemText: "Completa este dato (máximo 100 caracteres).",
	quantity: "La cantidad debe ser un entero de 1 a 999.",
	items: "La receta admite de 1 a 10 medicamentos.",
	unknownCode: "El código no está en el catálogo CIE-10.",
	addendum: "La adenda debe tener de 5 a 1000 caracteres.",
	annulment: "Indica el motivo (de 5 a 200 caracteres).",
} as const;

const vitalRange = (key: VitalKey) => {
	const { label, min, max, decimals } = VITAL_FIELDS[key];
	const message = `${label}: de ${min} a ${max}${decimals ? ", con un decimal como máximo" : ""}.`;
	const base = z
		.number({ error: message })
		.min(min, message)
		.max(max, message)
		.refine((value) => Number.isInteger(decimals ? Math.round(value * 1000) / 100 : value), message);
	return base.nullish();
};

const vitalsSchema = z
	.object({
		bpSystolic: vitalRange("bpSystolic"),
		bpDiastolic: vitalRange("bpDiastolic"),
		heartRate: vitalRange("heartRate"),
		respiratoryRate: vitalRange("respiratoryRate"),
		temperature: vitalRange("temperature"),
		oxygenSaturation: vitalRange("oxygenSaturation"),
		weight: vitalRange("weight"),
		height: vitalRange("height"),
	})
	.refine((v) => (v.bpSystolic == null) === (v.bpDiastolic == null), { path: ["bpDiastolic"], message: CLINICAL_MESSAGES.bloodPressure })
	.refine((v) => v.bpSystolic == null || v.bpDiastolic == null || v.bpSystolic > v.bpDiastolic, {
		path: ["bpSystolic"],
		message: CLINICAL_MESSAGES.bloodPressureOrder,
	});

const requiredText = (message: string) =>
	z.string({ error: message }).trim().min(1, message).max(TEXT_LIMIT, CLINICAL_MESSAGES.tooLong);

/** Texto opcional: vacío equivale a no registrado. */
const optionalText = (max: number) =>
	z
		.string()
		.trim()
		.max(max, CLINICAL_MESSAGES.tooLong)
		.nullish()
		.transform((value) => value || null);

const diagnosisSchema = z.object(
	{
		code: z.string({ error: CLINICAL_MESSAGES.primaryDiagnosis }).min(1, CLINICAL_MESSAGES.primaryDiagnosis).max(10),
		type: z.enum(["presumptive", "definitive"], { error: CLINICAL_MESSAGES.diagnosisType }),
	},
	{ error: CLINICAL_MESSAGES.primaryDiagnosis },
);

const itemText = z.string({ error: CLINICAL_MESSAGES.itemText }).trim().min(1, CLINICAL_MESSAGES.itemText).max(100, CLINICAL_MESSAGES.itemText);

const itemSchema = z.object({
	medicationId: z.string({ error: CLINICAL_MESSAGES.medication }).min(1, CLINICAL_MESSAGES.medication).max(64),
	dose: itemText,
	frequency: itemText,
	duration: itemText,
	quantity: z
		.number({ error: CLINICAL_MESSAGES.quantity })
		.int(CLINICAL_MESSAGES.quantity)
		.min(1, CLINICAL_MESSAGES.quantity)
		.max(999, CLINICAL_MESSAGES.quantity),
});

const itemsSchema = z
	.array(itemSchema)
	.max(ITEM_LIMIT, CLINICAL_MESSAGES.items)
	.refine((items) => new Set(items.map((item) => item.medicationId)).size === items.length, CLINICAL_MESSAGES.repeatedMedication);

type Loose = { instructions?: unknown; prescriptionItems?: unknown; primaryDiagnosis?: { code?: unknown }; secondaryDiagnosis?: { code?: unknown } | null };

export const consultationSchema = z
	.object({
		vitals: vitalsSchema.default({}),
		symptoms: requiredText(CLINICAL_MESSAGES.symptoms),
		physicalExam: optionalText(TEXT_LIMIT),
		primaryDiagnosis: diagnosisSchema,
		secondaryDiagnosis: diagnosisSchema.nullish(),
		instructions: optionalText(TEXT_LIMIT),
		treatmentDays: z
			.number({ error: CLINICAL_MESSAGES.treatmentDays })
			.int(CLINICAL_MESSAGES.treatmentDays)
			.min(1, CLINICAL_MESSAGES.treatmentDays)
			.max(365, CLINICAL_MESSAGES.treatmentDays)
			.nullish(),
		prescriptionItems: itemsSchema.default([]),
		observations: requiredText(CLINICAL_MESSAGES.observations),
		restCertificate: z.boolean().default(false),
	})
	// `when`: se señalan también cuando faltan otros campos (FR-015).
	.refine((v: Loose) => !Array.isArray(v.prescriptionItems) || v.prescriptionItems.length === 0 || !!String(v.instructions ?? "").trim(), {
		path: ["instructions"],
		message: CLINICAL_MESSAGES.instructions,
		when: () => true,
	})
	.refine((v: Loose) => !v.secondaryDiagnosis?.code || v.secondaryDiagnosis.code !== v.primaryDiagnosis?.code, {
		path: ["secondaryDiagnosis"],
		message: CLINICAL_MESSAGES.sameDiagnosis,
		when: () => true,
	});

export type ConsultationInput = z.output<typeof consultationSchema>;

/** Mensaje general de FR-015, en su orden; `undefined` si no falta nada de eso. */
export function consultationMessage(fields: Record<string, string>): string | undefined {
	if (fields.symptoms === CLINICAL_MESSAGES.symptoms || fields.observations === CLINICAL_MESSAGES.observations) {
		return CLINICAL_MESSAGES.missing;
	}
	if (fields.primaryDiagnosis || fields["primaryDiagnosis.code"]) return CLINICAL_MESSAGES.primaryDiagnosis;
	if (fields.instructions === CLINICAL_MESSAGES.instructions) return CLINICAL_MESSAGES.instructions;
	return undefined;
}

const draftNumber = z.number().nullish();
const draftString = (max: number) => z.string().max(max, CLINICAL_MESSAGES.tooLong).optional();
const draftDiagnosis = z.object({ code: draftString(10), type: z.enum(["presumptive", "definitive"]).optional() }).optional();

/** El borrador admite una ficha a medio escribir: solo limita tamaños (research R9). */
export const consultationDraftSchema = z.object({
	vitals: z
		.object({
			bpSystolic: draftNumber,
			bpDiastolic: draftNumber,
			heartRate: draftNumber,
			respiratoryRate: draftNumber,
			temperature: draftNumber,
			oxygenSaturation: draftNumber,
			weight: draftNumber,
			height: draftNumber,
		})
		.optional(),
	symptoms: draftString(TEXT_LIMIT),
	physicalExam: draftString(TEXT_LIMIT),
	primaryDiagnosis: draftDiagnosis,
	secondaryDiagnosis: draftDiagnosis,
	instructions: draftString(TEXT_LIMIT),
	treatmentDays: draftNumber,
	prescriptionItems: z
		.array(
			z.object({
				medicationId: draftString(64),
				dose: draftString(100),
				frequency: draftString(100),
				duration: draftString(100),
				quantity: draftNumber,
			}),
		)
		.max(ITEM_LIMIT, CLINICAL_MESSAGES.items)
		.optional(),
	observations: draftString(TEXT_LIMIT),
	restCertificate: z.boolean().optional(),
});

export const draftInput = z.object({
	content: consultationDraftSchema,
	version: z.number().int().min(0),
	editorId: z.uuid(),
});

/** Datos de "Guardar Consulta" que no son de la ficha: versión del borrador y pestaña. */
export const saveGuardInput = z.object({ draftVersion: z.number().int().min(0), editorId: z.uuid() });

export const antecedentSchema = z.object({
	bloodType: z.enum(BLOOD_TYPES).nullable(),
	allergies: optionalText(500),
	clinicalRisk: z.enum(["low", "moderate", "high"]).nullable(),
	riskNote: optionalText(200),
	vaccination: z.enum(["complete", "incomplete"]).nullable(),
	vaccinationNote: optionalText(200),
	version: z.number().int().min(1),
});

export const addendumSchema = z.object({
	text: z.string({ error: CLINICAL_MESSAGES.addendum }).trim().min(5, CLINICAL_MESSAGES.addendum).max(1000, CLINICAL_MESSAGES.addendum),
});

export const complementaryPrescriptionSchema = z.object({
	requestId: z.uuid(),
	items: itemsSchema.min(1, CLINICAL_MESSAGES.items),
});

export const annulmentSchema = z.object({
	reason: z.string({ error: CLINICAL_MESSAGES.annulment }).trim().min(5, CLINICAL_MESSAGES.annulment).max(200, CLINICAL_MESSAGES.annulment),
});

export const agendaQuery = z.object({ date: dateSchema.optional() });
export const patientSearchQuery = z.object({ q: z.string().trim().max(60).default("") });
export const pageQuery = z.object({ page: z.coerce.number().int().min(1).default(1) });
export const idParam = z.object({ id: idSchema });
export const studentIdParam = z.object({ studentId: idSchema });
