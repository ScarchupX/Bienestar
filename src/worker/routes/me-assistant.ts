/** Preguntas al asistente virtual (contracts/assistant.openapi.yaml; CU-19). No guarda el texto. */
import { containsPersonalData, type AssistantReply } from "@shared/assistant";
import { assistantInput } from "@shared/schemas/assistant";
import { Hono } from "hono";
import { getAssistant } from "../assistant/assistant";
import { buildInstructions } from "../assistant/knowledge";
import { getDb } from "../db/client";
import type { AppEnv } from "../env";
import { AppError } from "../errors";
import { requireRole } from "../middleware/role";
import { requireSession } from "../middleware/session";
import { refundQuestion, takeQuestion } from "../services/assistant-usage";
import { validate } from "../validation";

export const meAssistantRoutes = new Hono<AppEnv>().post(
	"/me/assistant",
	requireSession,
	requireRole("student"),
	validate("json", assistantInput),
	async (c) => {
		const { messages } = c.req.valid("json");
		if (messages.some((m) => m.role === "user" && containsPersonalData(m.content))) {
			throw new AppError("ASSISTANT_PERSONAL_DATA");
		}
		const db = getDb(c.env);
		const userId = c.get("auth").user.id;
		const now = Date.now();
		const remaining = await takeQuestion(db, userId, now);
		if (remaining === null) throw new AppError("ASSISTANT_LIMIT");

		const assistant = getAssistant(c.env);
		try {
			const answer = await assistant.answer(await buildInstructions(db, now), messages);
			return c.json({ answer, remaining, simulated: assistant.simulated } satisfies AssistantReply);
		} catch (error) {
			await refundQuestion(db, userId, now);
			// Solo el tipo: el mensaje de error podría repetir la pregunta (FR-019b).
			console.error("Asistente no disponible:", error instanceof Error ? error.name : typeof error);
			throw new AppError("ASSISTANT_UNAVAILABLE");
		}
	},
);
