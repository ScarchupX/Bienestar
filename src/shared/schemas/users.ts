import { z } from "zod";
import { ROLES } from "../roles";
import {
	MESSAGES,
	cmpSchema,
	dniSchema,
	emailSchema,
	firstNamesSchema,
	idSchema,
	lastNamesSchema,
	phoneSchema,
	positionSchema,
	reasonSchema,
	studentCodeSchema,
} from "./common";

export const USER_STATUSES = ["active", "suspended", "inactive"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const STATUS_LABELS: Record<UserStatus, string> = {
	active: "Activo",
	suspended: "Suspendido",
	inactive: "Inactivo",
};

const common = {
	firstNames: firstNamesSchema,
	lastNames: lastNamesSchema,
	dni: dniSchema,
	email: emailSchema,
	phone: phoneSchema.optional(),
};

/** Alta de usuario: datos comunes + los del rol (FR-026), discriminado por `role`. */
export const createUserInput = z.discriminatedUnion(
	"role",
	[
		z.object({ ...common, role: z.literal("student"), studentCode: studentCodeSchema, schoolId: idSchema }),
		z.object({ ...common, role: z.literal("doctor"), cmp: cmpSchema, specialtyId: idSchema }),
		z.object({ ...common, role: z.literal("admin"), position: positionSchema }),
	],
	{ error: MESSAGES.option },
);
export type CreateUserInput = z.infer<typeof createUserInput>;

/** Edición: el rol no se acepta (FR-029); campos desconocidos → 400. */
export const updateUserInput = z.strictObject({
	version: z.number().int().min(1),
	/** Citas afectadas que el administrador revisó (cambio de especialidad de un médico). */
	confirmedAppointmentIds: z.array(z.string().max(64)).max(2000).optional(),
	firstNames: firstNamesSchema.optional(),
	lastNames: lastNamesSchema.optional(),
	dni: dniSchema.optional(),
	email: emailSchema.optional(),
	phone: phoneSchema.optional(),
	studentCode: studentCodeSchema.optional(),
	schoolId: idSchema.optional(),
	cmp: cmpSchema.optional(),
	specialtyId: idSchema.optional(),
	position: positionSchema.optional(),
});
export type UpdateUserInput = z.infer<typeof updateUserInput>;

/** Cambio de estado: motivo obligatorio al suspender o desactivar (FR-030). */
export const changeStatusInput = z
	.object({
		status: z.enum(USER_STATUSES),
		reason: z.string().optional(),
		version: z.number().int().min(1),
		confirmedAppointmentIds: z.array(z.string().max(64)).max(2000).optional(),
	})
	.superRefine((value, ctx) => {
		if (value.status === "active") return;
		const result = reasonSchema.safeParse(value.reason ?? "");
		if (!result.success) {
			ctx.addIssue({ code: "custom", message: result.error.issues[0]?.message ?? MESSAGES.reason, path: ["reason"] });
		}
	})
	.transform((value) => ({
		...value,
		reason: value.status === "active" ? null : (value.reason ?? "").trim(),
	}));
export type ChangeStatusInput = z.infer<typeof changeStatusInput>;

export const listUsersQuery = z.object({
	role: z.enum(ROLES).optional(),
	q: z.string().trim().max(60).optional(),
	page: z.coerce.number().int().min(1).default(1),
});
export type ListUsersQuery = z.infer<typeof listUsersQuery>;

export const pageQuery = z.object({ page: z.coerce.number().int().min(1).default(1) });
