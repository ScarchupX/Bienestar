import { z } from "zod";
import { MESSAGES, newPasswordSchema, phoneSchema } from "./common";

/** Solo el teléfono es editable por el propio usuario (FR-016); cualquier otro campo → 400. */
export const updateProfileInput = z.strictObject({ phone: phoneSchema });
export type UpdateProfileInput = z.infer<typeof updateProfileInput>;

export const changePasswordInput = z
	.object({
		currentPassword: z.string({ error: MESSAGES.required }).min(1, MESSAGES.required).max(128),
		newPassword: newPasswordSchema,
		newPasswordConfirmation: z.string({ error: MESSAGES.passwordMismatch }),
	})
	.superRefine((value, ctx) => {
		if (value.newPassword !== value.newPasswordConfirmation) {
			ctx.addIssue({ code: "custom", message: MESSAGES.passwordMismatch, path: ["newPasswordConfirmation"] });
		}
		if (value.newPassword === value.currentPassword) {
			ctx.addIssue({ code: "custom", message: MESSAGES.passwordSameAsCurrent, path: ["newPassword"] });
		}
	});
export type ChangePasswordInput = z.infer<typeof changePasswordInput>;

export const NOTIFICATION_TYPES = [
	"appointment_booked",
	"appointment_cancelled",
	"appointment_rescheduled",
	"appointment_reminder",
	"penalty",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_TYPE_LABELS: Record<NotificationType, string> = {
	appointment_booked: "Cita registrada",
	appointment_cancelled: "Cita cancelada",
	appointment_rescheduled: "Cita reprogramada",
	appointment_reminder: "Recordatorio de cita",
	penalty: "Penalidad por inasistencia",
};

export const notificationPreferencesInput = z.object({
	preferences: z
		.array(z.object({ type: z.enum(NOTIFICATION_TYPES), emailEnabled: z.boolean() }))
		.length(NOTIFICATION_TYPES.length)
		.refine((items) => new Set(items.map((item) => item.type)).size === NOTIFICATION_TYPES.length, {
			message: "Indica una preferencia por cada tipo de notificación.",
		}),
});
export type NotificationPreferencesInput = z.infer<typeof notificationPreferencesInput>;
