/** Asistente virtual: límites y detección de datos personales (feature 005; FR-019a, FR-022). */
export const QUESTION_MAX = 300;
export const DAILY_QUESTIONS = 20;
export const HISTORY_MAX = 6;
/** Una respuesta vuelve como historial en la pregunta siguiente: más larga no pasaría la validación. */
export const ANSWER_MAX = 2000;

export interface AssistantMessage {
	role: "user" | "assistant";
	content: string;
}

export interface AssistantReply {
	answer: string;
	/** Preguntas que le quedan hoy. */
	remaining: number;
	simulated: boolean;
}

const PERSONAL_DATA = [
	/[^\s@]+@[^\s@]+\.[^\s@]+/, // correo
	/\d{8,}/, // DNI, código de estudiante o teléfono seguido
	/\d{3}[\s.-]\d{3}[\s.-]\d{3}/, // teléfono en grupos de tres
];

// shortcut: no reconoce nombres ni síntomas (riesgo aceptado, FR-019b); los cubre el aviso de uso.
export function containsPersonalData(text: string): boolean {
	return PERSONAL_DATA.some((pattern) => pattern.test(text));
}
