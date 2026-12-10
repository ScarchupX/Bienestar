/** Validaciones de la gestión de la DBU, compartidas por la API y la interfaz (feature 004). */
import { z } from "zod";
import { APPOINTMENT_STATUSES } from "../appointments";
import { addLimaMonths, utcToLimaParts } from "../datetime";
import { PENALTY_STATUSES } from "../penalties";
import { idSchema, requiredString, studentCodeSchema } from "./common";
import { dateSchema } from "./schedules";
import { pageQuery } from "./users";

export const DBU_MESSAGES = {
	resolution: "Indica el motivo (de 10 a 500 caracteres).",
	code: "Ingresa el código (máximo 30 caracteres).",
	name: "Ingresa el nombre (máximo 120 caracteres).",
	presentation: "Ingresa la presentación (máximo 120 caracteres).",
	minStock: "El stock mínimo debe ser un número entero, 0 o mayor.",
	lotNumber: "Ingresa el número de lote (máximo 40 caracteres).",
	quantity: "La cantidad debe ser un número entero mayor que 0.",
	expiresOn: "La fecha de vencimiento debe ser posterior a hoy.",
	writeoff: "Indica el motivo de la baja (máximo 300 caracteres).",
	prescriptionCode: "Ingresa el código de la receta.",
	items: "Indica al menos un medicamento a entregar, sin repetirlo.",
	rangeOrder: "La fecha final no puede ser anterior a la inicial.",
	rangeLength: "El periodo no puede superar un año.",
} as const;

const text = (message: string, max: number) => requiredString(message).max(max, message);
const count = (message: string, min: number) =>
	z.number({ error: message }).int(message).min(min, message).max(1_000_000, message);

/** Motivo al revocar una penalidad o justificar una falta (FR-001a, FR-007). */
export const resolutionInput = z.object({
	reason: z.string({ error: DBU_MESSAGES.resolution }).trim().min(10, DBU_MESSAGES.resolution).max(500, DBU_MESSAGES.resolution),
});

export const medicationInput = z.object({
	code: text(DBU_MESSAGES.code, 30),
	name: text(DBU_MESSAGES.name, 120),
	presentation: text(DBU_MESSAGES.presentation, 120),
	minStock: count(DBU_MESSAGES.minStock, 0),
});
export type MedicationInput = z.infer<typeof medicationInput>;

export const medicationUpdateInput = medicationInput.extend({ version: z.number().int().min(1) });
export type MedicationUpdateInput = z.infer<typeof medicationUpdateInput>;

export const lotInput = z.object({
	requestId: z.uuid(),
	number: text(DBU_MESSAGES.lotNumber, 40),
	quantity: count(DBU_MESSAGES.quantity, 1),
	expiresOn: dateSchema.refine((value) => value > utcToLimaParts(Date.now()).date, DBU_MESSAGES.expiresOn),
});
export type LotInput = z.infer<typeof lotInput>;

export const writeoffInput = z.object({ requestId: z.uuid(), reason: text(DBU_MESSAGES.writeoff, 300) });
export type WriteoffInput = z.infer<typeof writeoffInput>;

export const prescriptionLookupInput = z.object({
	code: text(DBU_MESSAGES.prescriptionCode, 20),
	studentCode: studentCodeSchema,
});
export type PrescriptionLookupInput = z.infer<typeof prescriptionLookupInput>;

export const dispenseInput = prescriptionLookupInput.extend({
	requestId: z.uuid(),
	items: z
		.array(z.object({ position: z.number().int().min(1).max(10), quantity: count(DBU_MESSAGES.quantity, 1) }))
		.min(1, DBU_MESSAGES.items)
		.refine((items) => new Set(items.map((item) => item.position)).size === items.length, DBU_MESSAGES.items),
});
export type DispenseInput = z.infer<typeof dispenseInput>;

const period = z.object({ from: dateSchema, to: dateSchema, format: z.enum(["csv"]).optional() });

const checkPeriod = ({ from, to }: { from: string; to: string }, context: z.RefinementCtx) => {
	if (to < from) context.addIssue({ code: "custom", path: ["to"], message: DBU_MESSAGES.rangeOrder });
	else if (to >= addLimaMonths(from, 12)) context.addIssue({ code: "custom", path: ["to"], message: DBU_MESSAGES.rangeLength });
};

/** Periodo de los reportes de inasistencias y de consumo (FR-023). */
export const reportQuery = period.superRefine(checkPeriod);
export type ReportQuery = z.infer<typeof reportQuery>;

/** Reporte de citas: periodo y filtros (FR-022). */
export const appointmentReportQuery = period
	.extend({
		specialtyId: idSchema.optional(),
		doctorId: idSchema.optional(),
		status: z.enum(APPOINTMENT_STATUSES).optional(),
	})
	.superRefine(checkPeriod);
export type AppointmentReportQuery = z.infer<typeof appointmentReportQuery>;

export const penaltyListQuery = pageQuery.extend({ status: z.enum(PENALTY_STATUSES).optional() });

export const medicationListQuery = pageQuery.extend({ q: z.string().trim().max(100).optional(), alert: z.enum(["true"]).optional() });
export const kardexQuery = pageQuery.extend({ format: z.enum(["csv"]).optional() });
