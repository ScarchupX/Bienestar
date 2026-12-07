import { z } from "zod";

// Mensajes por defecto de Zod en español para los casos no cubiertos abajo (constitución II).
z.config(z.locales.es());

/** Mensajes de validación (data-model, "Validaciones compartidas"). */
export const MESSAGES = {
	required: "Este campo es obligatorio.",
	email: "Ingresa un correo institucional @unsch.edu.pe.",
	emailFormat: "Ingresa un correo electrónico válido.",
	password: "La contraseña debe tener al menos 8 caracteres, con letras y números.",
	passwordMismatch: "Las contraseñas no coinciden.",
	passwordSameAsCurrent: "La nueva contraseña debe ser distinta de la actual.",
	dni: "El DNI debe tener 8 dígitos.",
	phone: "Ingresa un celular de 9 dígitos que empiece por 9.",
	studentCode: "El código de estudiante debe tener 8 dígitos.",
	cmp: "El número de colegiatura CMP debe tener entre 4 y 6 dígitos.",
	reason: "Indica el motivo (mínimo 5 caracteres).",
	firstNames: "Ingresa los nombres (máximo 80 caracteres).",
	lastNames: "Ingresa los apellidos (máximo 80 caracteres).",
	position: "Ingresa el cargo (entre 2 y 80 caracteres).",
	option: "Selecciona una opción.",
} as const;

export const INSTITUTIONAL_DOMAIN = "@unsch.edu.pe";

/** Texto obligatorio con un único mensaje para "falta" y "no cumple". */
export function requiredString(message: string) {
	return z.string({ error: message }).trim().min(1, message);
}

/** Correo institucional normalizado (trim + minúsculas) que termina en @unsch.edu.pe (RN10). */
export const emailSchema = z
	.string({ error: MESSAGES.email })
	.trim()
	.toLowerCase()
	.regex(/^[^\s@]+@unsch\.edu\.pe$/, MESSAGES.email);

/** Correo con formato válido, de cualquier dominio (solicitud de recuperación). */
export const anyEmailSchema = z
	.string({ error: MESSAGES.emailFormat })
	.trim()
	.toLowerCase()
	.max(254, MESSAGES.emailFormat)
	.regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, MESSAGES.emailFormat);

/** Política de contraseñas (FR-018). */
export const newPasswordSchema = z
	.string({ error: MESSAGES.password })
	.min(8, MESSAGES.password)
	.max(128, MESSAGES.password)
	.regex(/\p{L}/u, MESSAGES.password)
	.regex(/\d/, MESSAGES.password);

export const dniSchema = z.string({ error: MESSAGES.dni }).trim().regex(/^\d{8}$/, MESSAGES.dni);
export const phoneSchema = z
	.string({ error: MESSAGES.phone })
	.trim()
	.regex(/^9\d{8}$/, MESSAGES.phone)
	.nullable();
export const studentCodeSchema = z
	.string({ error: MESSAGES.studentCode })
	.trim()
	.regex(/^\d{8}$/, MESSAGES.studentCode);
export const cmpSchema = z.string({ error: MESSAGES.cmp }).trim().regex(/^\d{4,6}$/, MESSAGES.cmp);
export const reasonSchema = z
	.string({ error: MESSAGES.reason })
	.trim()
	.min(5, MESSAGES.reason)
	.max(300, "El motivo no puede superar los 300 caracteres.");
export const firstNamesSchema = requiredString(MESSAGES.firstNames).max(80, MESSAGES.firstNames);
export const lastNamesSchema = requiredString(MESSAGES.lastNames).max(80, MESSAGES.lastNames);
export const positionSchema = z
	.string({ error: MESSAGES.position })
	.trim()
	.min(2, MESSAGES.position)
	.max(80, MESSAGES.position);
export const idSchema = requiredString(MESSAGES.option).max(64, MESSAGES.option);

/** Convierte un ZodError en `{ campo: mensaje }` (primer mensaje por campo). */
export function fieldErrors(error: {
	issues: readonly { path: readonly PropertyKey[]; message: string }[];
}): Record<string, string> {
	const fields: Record<string, string> = {};
	for (const issue of error.issues) {
		const key = issue.path.length > 0 ? issue.path.map(String).join(".") : "_form";
		if (!(key in fields)) fields[key] = issue.message;
	}
	return fields;
}
