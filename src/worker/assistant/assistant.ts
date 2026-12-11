/** Puerto del asistente (constitución III, research R2): simulado salvo que se active el real. */
import type { AssistantMessage } from "@shared/assistant";
import type { Bindings } from "../env";
import { simulatedAssistant } from "./simulated-assistant";
import { workersAiAssistant } from "./workers-ai-assistant";

export interface Assistant {
	simulated: boolean;
	/** Lanza si no puede responder. */
	answer(instructions: string, messages: AssistantMessage[]): Promise<string>;
}

export function getAssistant(env: Bindings): Assistant {
	return env.ASSISTANT_ENABLED === "true" ? workersAiAssistant(env.AI) : simulatedAssistant;
}
