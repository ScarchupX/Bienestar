/**
 * Registro de errores sin datos (research R5, FR-035): Drizzle pone en su mensaje la sentencia y sus
 * parámetros, que pueden ser texto clínico. Solo se escribe el nombre y el mensaje del motor.
 */
export function logError(error: unknown): void {
	const name = error instanceof Error ? error.name : typeof error;
	let cause = error;
	while (cause instanceof Error && cause.cause instanceof Error) cause = cause.cause;
	const message = cause instanceof Error ? cause.message : "";
	console.error("Error no previsto:", name, /failed query|params:/i.test(message) ? "(consulta fallida)" : message);
}
