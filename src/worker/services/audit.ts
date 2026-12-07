/**
 * Registro de eventos de seguridad (FR-034). Los eventos son de solo lectura en la base
 * (triggers, FR-034a) y su detalle nunca contiene contraseñas, tokens ni correos (FR-035).
 */
import { STATUS_LABELS, type UserStatus } from "@shared/schemas/users";
import type { Db } from "../db/client";
import { eventoSeguridad } from "../db/schema";

export const EVENT_TYPES = [
	"LOGIN_SUCCEEDED",
	"LOGIN_FAILED",
	"ACCOUNT_LOCKED",
	"LOGOUT",
	"PASSWORD_CHANGED",
	"PASSWORD_RESET_REQUESTED",
	"PASSWORD_SET_VIA_LINK",
	"ACTIVATION_LINK_SENT",
	"RESET_LINK_SENT_BY_ADMIN",
	"USER_CREATED",
	"USER_UPDATED",
	"USER_STATUS_CHANGED",
	"OUTBOX_MESSAGE_OPENED",
	"PROFILE_UPDATED",
	"SCHEDULE_CREATED",
	"SCHEDULE_UPDATED",
	"SCHEDULE_DEACTIVATED",
	"CLOSURE_CREATED",
	"CLOSURE_REOPENED",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

const LABELS: Record<EventType, string> = {
	LOGIN_SUCCEEDED: "Inicio de sesión",
	LOGIN_FAILED: "Intento de acceso fallido",
	ACCOUNT_LOCKED: "Bloqueo temporal",
	LOGOUT: "Cierre de sesión",
	PASSWORD_CHANGED: "Cambio de contraseña",
	PASSWORD_RESET_REQUESTED: "Solicitud de restablecimiento",
	PASSWORD_SET_VIA_LINK: "Contraseña fijada con enlace",
	ACTIVATION_LINK_SENT: "Envío de enlace de activación",
	RESET_LINK_SENT_BY_ADMIN: "Enlace de restablecimiento enviado por la DBU",
	USER_CREATED: "Alta de usuario",
	USER_UPDATED: "Edición de datos",
	USER_STATUS_CHANGED: "Cambio de estado",
	OUTBOX_MESSAGE_OPENED: "Apertura de correo en la bandeja simulada",
	PROFILE_UPDATED: "Actualización del perfil",
	SCHEDULE_CREATED: "Alta de horario de atención",
	SCHEDULE_UPDATED: "Cambio de horario de atención",
	SCHEDULE_DEACTIVATED: "Baja de horario de atención",
	CLOSURE_CREATED: "Cierre de horarios",
	CLOSURE_REOPENED: "Reapertura de horarios",
};

export function eventLabel(type: string): string {
	return LABELS[type as EventType] ?? type;
}

export type EventDetail = Record<string, string | number | boolean | null | string[]>;

const SENSITIVE_KEY = /password|token|email|correo|contrase/i;

function assertSafeDetail(detail: EventDetail | undefined | null): void {
	if (!detail) return;
	for (const key of Object.keys(detail)) {
		if (SENSITIVE_KEY.test(key)) {
			throw new Error(`El detalle de un evento no puede incluir "${key}" (FR-035)`);
		}
	}
}

export interface EventInput {
	target?: string | null;
	actor?: string | null;
	detail?: EventDetail | null;
	at?: number;
}

/** Sentencia de inserción para usarla dentro de un `batch` atómico. */
export function buildEventStatement(db: Db, type: EventType, input: EventInput = {}) {
	assertSafeDetail(input.detail);
	return db.insert(eventoSeguridad).values({
		id: crypto.randomUUID(),
		type,
		occurredAt: input.at ?? Date.now(),
		targetUsuarioId: input.target ?? null,
		actorUsuarioId: input.actor ?? null,
		detail: input.detail ? JSON.stringify(input.detail) : null,
	});
}

export async function recordEvent(db: Db, type: EventType, input: EventInput = {}): Promise<string> {
	assertSafeDetail(input.detail);
	const id = crypto.randomUUID();
	await db.insert(eventoSeguridad).values({
		id,
		type,
		occurredAt: input.at ?? Date.now(),
		targetUsuarioId: input.target ?? null,
		actorUsuarioId: input.actor ?? null,
		detail: input.detail ? JSON.stringify(input.detail) : null,
	});
	return id;
}

const FIELD_LABELS: Record<string, string> = {
	firstNames: "nombres",
	lastNames: "apellidos",
	dni: "DNI",
	email: "correo",
	phone: "teléfono",
	studentCode: "código de estudiante",
	schoolId: "escuela profesional",
	cmp: "CMP",
	specialtyId: "especialidad",
	position: "cargo",
};

const FAILURE_REASONS: Record<string, string> = {
	unknown_account: "Cuenta no registrada",
	wrong_password: "Contraseña incorrecta",
	activation_pending: "Activación pendiente",
	locked: "Intento durante el bloqueo",
};

/** Texto en español del detalle, para el historial del administrador (FR-034a). */
export function describeEvent(type: string, detail: EventDetail | null): string | null {
	if (!detail) return null;
	switch (type) {
		case "USER_STATUS_CHANGED": {
			const from = STATUS_LABELS[detail.from as UserStatus] ?? String(detail.from);
			const to = STATUS_LABELS[detail.to as UserStatus] ?? String(detail.to);
			return `De ${from} a ${to}.${detail.reason ? ` Motivo: ${String(detail.reason)}` : ""}`;
		}
		case "LOGIN_FAILED":
			return FAILURE_REASONS[String(detail.reason)] ?? null;
		case "USER_UPDATED":
		case "PROFILE_UPDATED": {
			const fields = Array.isArray(detail.fields) ? detail.fields : [];
			return fields.length > 0 ? `Campos: ${fields.map((field) => FIELD_LABELS[field] ?? field).join(", ")}` : null;
		}
		case "ACCOUNT_LOCKED":
			return "Bloqueo de 15 minutos tras 5 intentos fallidos";
		case "PASSWORD_SET_VIA_LINK":
			return detail.linkType === "activation" ? "Activación de la cuenta" : "Restablecimiento de contraseña";
		case "OUTBOX_MESSAGE_OPENED":
			return typeof detail.subject === "string" ? `Mensaje: ${detail.subject}` : null;
		case "USER_CREATED":
			return typeof detail.role === "string" ? `Rol: ${detail.role}` : null;
		case "CLOSURE_CREATED":
			return typeof detail.reason === "string" ? `Motivo: ${detail.reason}` : null;
		default:
			return null;
	}
}

export function parseDetail(raw: string | null): EventDetail | null {
	if (!raw) return null;
	try {
		return JSON.parse(raw) as EventDetail;
	} catch {
		return null;
	}
}
