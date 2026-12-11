/** Códigos de error de la API y sus mensajes en español (contracts/README.md, constitución II). */

import type { AffectedAppointment, ConflictAppointment } from "./appointments";
import { formatDate, formatTime } from "./datetime";

export const ERRORS = {
	VALIDATION_ERROR: { status: 400, message: "Revisa los campos marcados." },
	CURRENT_PASSWORD_INCORRECT: { status: 400, message: "La contraseña actual no es correcta." },
	UNAUTHENTICATED: { status: 401, message: "Tu sesión terminó. Inicia sesión nuevamente." },
	INVALID_CREDENTIALS: { status: 401, message: "Correo electrónico o contraseña incorrectos" },
	FORBIDDEN: { status: 403, message: "No tienes permiso para realizar esta acción." },
	CSRF_REJECTED: { status: 403, message: "La solicitud no se pudo verificar. Recarga la página." },
	ACCOUNT_SUSPENDED: {
		status: 403,
		message: "Tu cuenta está suspendida. Comunícate con la Dirección de Bienestar Universitario.",
	},
	ACCOUNT_INACTIVE: {
		status: 403,
		message: "Tu cuenta está inactiva. Comunícate con la Dirección de Bienestar Universitario.",
	},
	ACCOUNT_WITHOUT_ROLE: {
		status: 403,
		message: "Tu cuenta no tiene un rol asignado. Comunícate con la Dirección de Bienestar Universitario.",
	},
	NOT_FOUND: { status: 404, message: "No se encontró el recurso solicitado." },
	DUPLICATE_VALUE: { status: 409, message: "Ya existe un usuario con ese dato." },
	VERSION_CONFLICT: {
		status: 409,
		message: "Los datos de este usuario cambiaron. Recárgalos antes de guardar.",
	},
	SELF_STATUS_CHANGE_FORBIDDEN: {
		status: 409,
		message: "No puedes suspender ni desactivar tu propia cuenta.",
	},
	LAST_ACTIVE_ADMIN: { status: 409, message: "Debe quedar al menos un administrador activo." },
	ALREADY_ACTIVATED: { status: 409, message: "Esta cuenta ya está activada." },
	LINK_INVALID: { status: 410, message: "El enlace no es válido o ya caducó. Solicita uno nuevo." },
	ACCOUNT_LOCKED: {
		status: 423,
		message: "Cuenta bloqueada temporalmente por intentos fallidos.",
	},
	SLOT_TAKEN: { status: 409, message: "El horario seleccionado acaba de ser reservado. Elige otro." },
	SLOT_UNAVAILABLE: { status: 409, message: "Ese horario ya no está disponible. Elige otro." },
	APPOINTMENT_OVERLAP: { status: 409, message: "Ya tienes una cita en esa fecha y hora." },
	SPECIALTY_LIMIT: { status: 409, message: "Ya tienes una cita activa en esta especialidad." },
	APPOINTMENT_NOT_MODIFIABLE: { status: 409, message: "Esta cita ya no se puede modificar." },
	APPOINTMENT_CHANGED: { status: 409, message: "La cita cambió. Recárgala antes de continuar." },
	PENALTY_ACTIVE: { status: 403, message: "No puedes reservar mientras tengas una penalidad activa." },
	SCHEDULE_OVERLAP: { status: 409, message: "El horario se cruza con otra programación." },
	SCHEDULE_CHANGED: { status: 409, message: "La programación cambió. Recárgala antes de guardar." },
	APPOINTMENTS_AFFECTED: { status: 409, message: "Hay citas afectadas. Revísalas y confirma." },
	CLINICAL_ACCESS_DENIED: { status: 403, message: "No tienes acceso a esta información." },
	ARRIVAL_NOT_ALLOWED: { status: 409, message: "No se puede registrar la llegada de esta cita." },
	ARRIVAL_UNDO_NOT_ALLOWED: { status: 409, message: "La llegada ya no se puede deshacer." },
	NO_SHOW_TOO_EARLY: { status: 409, message: "Todavía no puedes marcar la inasistencia." },
	NO_SHOW_NOT_ALLOWED: { status: 409, message: "No se puede marcar la inasistencia de esta cita." },
	NO_SHOW_UNDO_NOT_ALLOWED: { status: 409, message: "La inasistencia ya no se puede deshacer." },
	ATTENTION_NOT_ALLOWED: { status: 409, message: "Esta cita no tiene una llegada registrada." },
	CONSULTATION_ALREADY_SAVED: { status: 409, message: "La consulta de esta cita ya fue registrada." },
	DRAFT_STALE: { status: 409, message: "Hay una versión más nueva del borrador. Recarga la ficha antes de continuar." },
	MEDICATION_EXPIRED: { status: 409, message: "Un medicamento de la receta está vencido." },
	PRESCRIPTION_WINDOW_CLOSED: { status: 409, message: "Venció el plazo para emitir la receta complementaria." },
	PRESCRIPTION_LIMIT: { status: 409, message: "Esta consulta ya tiene 2 recetas complementarias vigentes." },
	PRESCRIPTION_NOT_ANNULLABLE: { status: 409, message: "Esta receta ya no se puede anular." },
	ANTECEDENTS_CHANGED: { status: 409, message: "Los antecedentes cambiaron. Revísalos antes de guardar." },
	PENALTY_NOT_ACTIVE: { status: 409, message: "Esta penalidad ya no está activa. Recarga la lista." },
	ABSENCE_ALREADY_RESOLVED: { status: 409, message: "Esta inasistencia ya fue resuelta. Recarga la lista." },
	MEDICATION_CODE_TAKEN: { status: 409, message: "Ya existe un medicamento con ese código." },
	MEDICATION_CHANGED: { status: 409, message: "El medicamento cambió. Recárgalo antes de guardar." },
	LOT_EXPIRY_MISMATCH: { status: 409, message: "Ese lote ya existe con otra fecha de vencimiento." },
	LOT_EMPTY: { status: 409, message: "Ese lote ya no tiene existencias." },
	PRESCRIPTION_NOT_FOUND: { status: 404, message: "No se encontró una receta con esos datos" },
	PRESCRIPTION_ANNULLED: { status: 409, message: "La receta está anulada y no puede dispensarse." },
	PRESCRIPTION_DISPENSED: { status: 409, message: "La receta tiene entregas y no se puede anular." },
	DISPENSE_EXCEEDS_PENDING: { status: 409, message: "La cantidad supera lo pendiente de entrega." },
	INSUFFICIENT_STOCK: { status: 409, message: "No hay stock suficiente." },
	ASSISTANT_PERSONAL_DATA: {
		status: 400,
		message: "Borra los datos personales (correo, DNI, código o teléfono) y vuelve a preguntar.",
	},
	ASSISTANT_LIMIT: { status: 429, message: "Llegaste a las 20 preguntas de hoy. Podrás preguntar de nuevo mañana." },
	ASSISTANT_UNAVAILABLE: { status: 503, message: "El asistente no está disponible por el momento." },
	INTERNAL_ERROR: { status: 500, message: "Ocurrió un error inesperado. Intenta nuevamente." },
} as const satisfies Record<string, { status: number; message: string }>;

export type ErrorCode = keyof typeof ERRORS;

/** Mensaje de suspensión de reservas con la fecha de fin y el motivo (FR-022). */
export function penaltyMessage(endsAt: number, reason: string): string {
	// `endsAt` es exclusivo: se muestra el último día completo de suspensión (FR-002).
	return `No puedes reservar hasta el ${formatDate(endsAt - 1)}: ${reason}.`;
}

export function noShowTooEarlyMessage(allowedAt: number): string {
	return `Podrás marcar la inasistencia desde las ${formatTime(allowedAt)}.`;
}

export function expiredMedicationMessage(name: string): string {
	return `El medicamento ${name} está vencido.`;
}

export interface ApiErrorBody {
	error: {
		code: ErrorCode;
		message: string;
		fields?: Record<string, string>;
		retryAfterSeconds?: number;
		/** Cita que provoca el conflicto. */
		appointment?: ConflictAppointment;
		/** Citas afectadas que el administrador debe confirmar. */
		affected?: AffectedAppointment[];
	};
}

/** Mensaje de bloqueo con los minutos restantes, redondeados hacia arriba (FR-004). */
export function lockedMessage(retryAfterSeconds: number): string {
	const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
	return `${ERRORS.ACCOUNT_LOCKED.message} Intenta nuevamente en ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`;
}
