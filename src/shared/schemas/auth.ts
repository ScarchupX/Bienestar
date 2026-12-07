import { z } from "zod";
import { MESSAGES, anyEmailSchema, newPasswordSchema } from "./common";

/**
 * Login: el correo solo se normaliza; un dominio distinto responde 401 INVALID_CREDENTIALS
 * (FR-002), no un error de validación.
 */
export const loginInput = z.object({
	email: z.string({ error: MESSAGES.required }).trim().toLowerCase().min(1, MESSAGES.required).max(254),
	password: z.string({ error: MESSAGES.required }).min(1, MESSAGES.required).max(128),
});
export type LoginInput = z.infer<typeof loginInput>;

export const passwordResetRequestInput = z.object({ email: anyEmailSchema });
export type PasswordResetRequestInput = z.infer<typeof passwordResetRequestInput>;

/** Token de enlace: 32 bytes en base64url = 43 caracteres. */
export const linkTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, "El enlace no es válido.");

export const verifyLinkInput = z.object({ token: linkTokenSchema });

export const setPasswordInput = z
	.object({
		token: linkTokenSchema,
		password: newPasswordSchema,
		passwordConfirmation: z.string({ error: MESSAGES.passwordMismatch }),
	})
	.refine((value) => value.password === value.passwordConfirmation, {
		message: MESSAGES.passwordMismatch,
		path: ["passwordConfirmation"],
	});
export type SetPasswordInput = z.infer<typeof setPasswordInput>;
