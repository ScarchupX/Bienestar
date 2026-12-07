import { z } from "zod";
import { idSchema, reasonSchema } from "./common";
import { dateSchema } from "./schedules";

export const APPOINTMENT_MESSAGES = {
	acceptRules: "Debes aceptar el reglamento para confirmar la cita.",
	consultationReason: "El motivo de consulta no puede superar los 300 caracteres.",
	acknowledgeLate: "Confirma que entiendes que este cambio es tardío.",
} as const;

const versionSchema = z.number().int().min(1);

export const bookInput = z.object({
	blockId: idSchema,
	reason: z
		.string()
		.trim()
		.max(300, APPOINTMENT_MESSAGES.consultationReason)
		.nullish()
		.transform((value) => value || null),
	acceptRules: z.literal(true, { error: APPOINTMENT_MESSAGES.acceptRules }),
});
export type BookInput = z.infer<typeof bookInput>;

export const cancelInput = z.object({
	reason: reasonSchema,
	version: versionSchema,
	acknowledgeLate: z.boolean(),
});
export type CancelInput = z.infer<typeof cancelInput>;

export const rescheduleInput = z.object({
	blockId: idSchema,
	version: versionSchema,
	acknowledgeLate: z.boolean(),
});
export type RescheduleInput = z.infer<typeof rescheduleInput>;

export const listAppointmentsQuery = z.object({
	tab: z.enum(["all", "scheduled", "attended", "cancelled"]).default("all"),
	q: z.string().trim().max(60).optional(),
	page: z.coerce.number().int().min(1).default(1),
});
export type ListAppointmentsQuery = z.infer<typeof listAppointmentsQuery>;

export const availabilityQuery = z.object({
	doctorId: idSchema,
	weekStart: dateSchema,
	month: z
		.string()
		.regex(/^\d{4}-(0[1-9]|1[0-2])$/)
		.optional(),
	appointmentId: z.string().max(64).optional(),
});
export type AvailabilityQuery = z.infer<typeof availabilityQuery>;
