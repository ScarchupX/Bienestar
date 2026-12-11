import { z } from "zod";
import { ANSWER_MAX, HISTORY_MAX, QUESTION_MAX } from "../assistant";

const message = z
	.object({
		role: z.enum(["user", "assistant"]),
		content: z.string().trim().min(1).max(ANSWER_MAX),
	})
	.refine((m) => m.role !== "user" || m.content.length <= QUESTION_MAX, {
		message: `La pregunta no puede superar los ${QUESTION_MAX} caracteres.`,
		path: ["content"],
	});

export const assistantInput = z.object({
	messages: z
		.array(message)
		.min(1)
		.max(HISTORY_MAX)
		.refine((messages) => messages.at(-1)?.role === "user", { message: "El último mensaje debe ser la pregunta." }),
});
