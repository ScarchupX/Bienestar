import { zValidator } from "@hono/zod-validator";
import { fieldErrors } from "@shared/schemas/common";
import type { ValidationTargets } from "hono";
import type { ZodType } from "zod";
import { AppError } from "./errors";

/**
 * Valida la entrada con los esquemas Zod compartidos (constitución VII): un error se convierte en
 * 400 VALIDATION_ERROR con un mensaje por campo.
 */
export function validate<T extends ZodType, Target extends keyof ValidationTargets>(target: Target, schema: T) {
	return zValidator(target, schema, (result) => {
		if (!result.success) {
			throw new AppError("VALIDATION_ERROR", { fields: fieldErrors(result.error) });
		}
	});
}
