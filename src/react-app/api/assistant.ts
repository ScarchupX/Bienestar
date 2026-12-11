import type { AssistantMessage, AssistantReply } from "@shared/assistant";
import { useMutation } from "@tanstack/react-query";
import { apiFetch } from "./client";

export function useAskAssistant() {
	return useMutation({
		mutationFn: (messages: AssistantMessage[]) =>
			apiFetch<AssistantReply>("/me/assistant", { method: "POST", body: { messages } }),
	});
}
