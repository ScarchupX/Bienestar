/** Enlaces de activación y restablecimiento (FR-022, FR-024, FR-027). */
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiFetch } from "./client";

export interface LinkInfo {
	type: "activation" | "reset";
	email: string;
	expiresAt: number;
}

export function useVerifyLink(token: string | null) {
	return useQuery({
		queryKey: ["link", token],
		queryFn: ({ signal }) => apiFetch<LinkInfo>("/auth/links/verify", { method: "POST", body: { token }, signal }),
		enabled: Boolean(token),
		retry: false,
		staleTime: Infinity,
	});
}

export function useSetPassword() {
	return useMutation({
		mutationFn: (input: { token: string; password: string; passwordConfirmation: string }) =>
			apiFetch<void>("/auth/set-password", { method: "POST", body: input }),
	});
}
