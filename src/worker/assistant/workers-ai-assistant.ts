/** Asistente real con Workers AI (feature 005: research R1). No activa ninguna función que guarde el texto. */
import { ANSWER_MAX } from "@shared/assistant";
import type { Assistant } from "./assistant";

const MODEL = "@cf/google/gemma-4-26b-a4b-it";

/** Lo único que se usa del binding `ai`. */
export interface AiBinding {
	run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

export function workersAiAssistant(ai: AiBinding | undefined): Assistant {
	return {
		simulated: false,
		async answer(instructions, messages) {
			if (!ai) throw new Error("Falta el binding AI");
			const result = (await ai.run(MODEL, {
				messages: [{ role: "system", content: instructions }, ...messages],
				max_completion_tokens: 400,
				temperature: 0.2,
				chat_template_kwargs: { enable_thinking: false },
			})) as { choices?: { message?: { content?: string | null } }[] };
			const text = result.choices?.[0]?.message?.content?.trim();
			if (!text) throw new Error("Respuesta vacía");
			return text.slice(0, ANSWER_MAX);
		},
	};
}
