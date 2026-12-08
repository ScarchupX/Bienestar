/** Cliente HTTP de la SPA: JSON, cookie de sesión del mismo origen y errores tipados (contracts/README.md). */
import type { AffectedAppointment, ConflictAppointment } from "@shared/appointments";
import { ERRORS, type ApiErrorBody, type ErrorCode } from "@shared/errors";

export const API_BASE = "/api/v1";

export class ApiError extends Error {
	readonly status: number;
	readonly code: ErrorCode;
	readonly fields: Record<string, string>;
	readonly retryAfterSeconds: number | undefined;
	readonly appointment: ConflictAppointment | undefined;
	readonly affected: AffectedAppointment[] | undefined;

	constructor(status: number, body: Partial<ApiErrorBody["error"]>) {
		const code = body.code ?? (status >= 500 ? "INTERNAL_ERROR" : "VALIDATION_ERROR");
		super(body.message ?? ERRORS[code]?.message ?? ERRORS.INTERNAL_ERROR.message);
		this.name = "ApiError";
		this.status = status;
		this.code = code;
		this.fields = body.fields ?? {};
		this.retryAfterSeconds = body.retryAfterSeconds;
		this.appointment = body.appointment;
		this.affected = body.affected;
	}
}

export interface RequestOptions {
	method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
	body?: unknown;
	signal?: AbortSignal;
	/** La petición termina aunque la página se cierre (autoguardado al salir). */
	keepalive?: boolean;
	/** No avisar al manejador global de sesión terminada (login y consulta de sesión). */
	skipSessionHandler?: boolean;
}

/** Códigos que indican que la sesión ya no sirve: se vuelve al login (FR-006, T067). */
const SESSION_ENDED: ReadonlySet<ErrorCode> = new Set(["UNAUTHENTICATED", "ACCOUNT_SUSPENDED", "ACCOUNT_INACTIVE"]);

let onSessionEnded: ((error: ApiError) => void) | null = null;

/** Registra quién reacciona cuando una llamada descubre que la sesión terminó. */
export function setSessionEndedHandler(handler: ((error: ApiError) => void) | null): void {
	onSessionEnded = handler;
}

/** Llama a la API; lanza `ApiError` en cualquier respuesta que no sea 2xx. 204 → `undefined`. */
export async function apiFetch<T = unknown>(
	path: string,
	{ method = "GET", body, signal, keepalive, skipSessionHandler = false }: RequestOptions = {},
): Promise<T> {
	let response: Response;
	try {
		response = await fetch(`${API_BASE}${path}`, {
			method,
			credentials: "same-origin",
			headers: body === undefined ? { Accept: "application/json" } : { Accept: "application/json", "Content-Type": "application/json" },
			body: body === undefined ? undefined : JSON.stringify(body),
			signal,
			keepalive,
		});
	} catch (error) {
		if (error instanceof DOMException && error.name === "AbortError") throw error;
		throw new ApiError(0, {
			code: "INTERNAL_ERROR",
			message: "No se pudo conectar con el servidor. Revisa tu conexión e intenta nuevamente.",
		});
	}

	if (response.status === 204) return undefined as T;
	const data: unknown = await response.json().catch(() => null);
	if (!response.ok) {
		const error = new ApiError(response.status, (data as Partial<ApiErrorBody> | null)?.error ?? {});
		if (!skipSessionHandler && SESSION_ENDED.has(error.code)) onSessionEnded?.(error);
		throw error;
	}
	return data as T;
}

export function isApiError(error: unknown, code?: ErrorCode): error is ApiError {
	return error instanceof ApiError && (code === undefined || error.code === code);
}
