import type { AffectedAppointment, ConflictAppointment } from "@shared/appointments";
import { ERRORS, type ApiErrorBody, type ErrorCode } from "@shared/errors";
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";

/** Error de negocio con código del catálogo de contracts/README.md (research R11). */
export class AppError extends Error {
	readonly code: ErrorCode;
	readonly fields?: Record<string, string>;
	readonly retryAfterSeconds?: number;
	readonly customMessage?: string;
	readonly appointment?: ConflictAppointment;
	readonly affected?: AffectedAppointment[];

	constructor(
		code: ErrorCode,
		options: {
			fields?: Record<string, string>;
			retryAfterSeconds?: number;
			message?: string;
			appointment?: ConflictAppointment;
			affected?: AffectedAppointment[];
		} = {},
	) {
		super(options.message ?? ERRORS[code].message);
		this.code = code;
		this.fields = options.fields;
		this.retryAfterSeconds = options.retryAfterSeconds;
		this.customMessage = options.message;
		this.appointment = options.appointment;
		this.affected = options.affected;
	}

	get status(): ContentfulStatusCode {
		return ERRORS[this.code].status as ContentfulStatusCode;
	}
}

/** Respuesta `{ error: { code, message, fields?, retryAfterSeconds? } }`. */
export function errorResponse(c: Context, error: AppError): Response {
	const body: ApiErrorBody = { error: { code: error.code, message: error.message } };
	if (error.fields) body.error.fields = error.fields;
	if (error.retryAfterSeconds !== undefined) body.error.retryAfterSeconds = error.retryAfterSeconds;
	if (error.appointment) body.error.appointment = error.appointment;
	if (error.affected) body.error.affected = error.affected;
	return c.json(body, error.status);
}
