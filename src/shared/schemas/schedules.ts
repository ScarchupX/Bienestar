import { z } from "zod";
import { timeToMinute } from "../datetime";
import { SHIFT_BOUNDARY_MINUTE } from "../slots";
import { MESSAGES, idSchema } from "./common";

export const SCHEDULE_MESSAGES = {
	weekdays: "Selecciona al menos un día, de lunes a sábado, sin repetir.",
	time: "Usa horas en punto o y media (p. ej. 08:30).",
	endAfterStart: "La hora de fin debe ser posterior a la de inicio.",
	morning: "El turno mañana termina como máximo a las 13:00.",
	afternoon: "El turno tarde empieza desde las 13:00.",
	date: "Ingresa una fecha válida.",
	validTo: "La vigencia no puede terminar antes de empezar.",
	shortReason: "Indica el motivo (entre 5 y 200 caracteres).",
} as const;

export const timeSchema = z
	.string({ error: SCHEDULE_MESSAGES.time })
	.regex(/^([01]\d|2[0-3]):(00|30)$/, SCHEDULE_MESSAGES.time);

export const dateSchema = z
	.string({ error: SCHEDULE_MESSAGES.date })
	.regex(/^\d{4}-\d{2}-\d{2}$/, SCHEDULE_MESSAGES.date)
	.refine((value) => {
		const parsed = new Date(`${value}T00:00:00Z`);
		return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
	}, SCHEDULE_MESSAGES.date);

/** Motivos que escribe la DBU (5–200). */
export const shortReasonSchema = z
	.string({ error: SCHEDULE_MESSAGES.shortReason })
	.trim()
	.min(5, SCHEDULE_MESSAGES.shortReason)
	.max(200, SCHEDULE_MESSAGES.shortReason);

/** Confirmación de las citas afectadas que el administrador revisó (FR-012). */
export const confirmationFields = {
	confirmedAppointmentIds: z.array(z.string().max(64)).max(2000).optional(),
	affectedReason: shortReasonSchema.optional(),
};

const versionSchema = z.number().int().min(1);

const scheduleShape = {
	doctorId: idSchema,
	roomId: idSchema,
	weekdays: z
		.array(z.number(), { error: SCHEDULE_MESSAGES.weekdays })
		.min(1, SCHEDULE_MESSAGES.weekdays)
		.refine(
			(days) => new Set(days).size === days.length && days.every((day) => Number.isInteger(day) && day >= 1 && day <= 6),
			SCHEDULE_MESSAGES.weekdays,
		),
	shift: z.enum(["morning", "afternoon"], { error: MESSAGES.option }),
	startTime: timeSchema,
	endTime: timeSchema,
	validFrom: dateSchema,
	validTo: dateSchema,
};

interface ScheduleRanges {
	shift: "morning" | "afternoon";
	startTime: string;
	endTime: string;
	validFrom: string;
	validTo: string;
}

function checkRanges(value: ScheduleRanges, ctx: z.RefinementCtx) {
	const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
	const start = timeToMinute(value.startTime);
	const end = timeToMinute(value.endTime);
	if (end <= start) issue("endTime", SCHEDULE_MESSAGES.endAfterStart);
	else if (value.shift === "morning" && end > SHIFT_BOUNDARY_MINUTE) issue("endTime", SCHEDULE_MESSAGES.morning);
	if (value.shift === "afternoon" && start < SHIFT_BOUNDARY_MINUTE) issue("startTime", SCHEDULE_MESSAGES.afternoon);
	if (value.validTo < value.validFrom) issue("validTo", SCHEDULE_MESSAGES.validTo);
}

/** Valida la forma de los campos y de los rangos entre sí; el resto se valida en el servidor. */
export const scheduleInput = z.object(scheduleShape).superRefine(checkRanges);
export type ScheduleInput = z.infer<typeof scheduleInput>;

export const scheduleUpdateInput = z
	.object({ ...scheduleShape, ...confirmationFields, version: versionSchema })
	.superRefine(checkRanges);
export type ScheduleUpdateInput = z.infer<typeof scheduleUpdateInput>;

export const scheduleDeactivateInput = z.object({ ...confirmationFields, version: versionSchema });
export type ScheduleDeactivateInput = z.infer<typeof scheduleDeactivateInput>;

export const closureInput = z
	.object({
		doctorId: idSchema.nullable().optional(),
		date: dateSchema,
		from: timeSchema.optional(),
		to: z.union([timeSchema, z.literal("24:00")]).optional(),
		reason: shortReasonSchema,
		...confirmationFields,
	})
	.superRefine((value, ctx) => {
		if (value.to !== undefined && timeToMinute(value.to) <= timeToMinute(value.from ?? "00:00")) {
			ctx.addIssue({ code: "custom", path: ["to"], message: SCHEDULE_MESSAGES.endAfterStart });
		}
	});
export type ClosureInput = z.infer<typeof closureInput>;

export const doctorQuery = z.object({ doctorId: idSchema });
export const agendaQuery = z.object({ doctorId: idSchema, weekStart: dateSchema });
