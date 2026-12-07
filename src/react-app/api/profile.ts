/** Perfil propio: datos, contraseña y preferencias de notificación (CU-02 RF04). */
import type { Role } from "@shared/roles";
import type { ChangePasswordInput, NotificationType } from "@shared/schemas/profile";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

export interface Profile {
	id: string;
	email: string;
	role: Role;
	firstNames: string;
	lastNames: string;
	dni: string;
	phone: string | null;
	studentCode?: string;
	school?: string;
	cmp?: string;
	specialty?: string;
	position?: string;
	passwordChangedAt: number | null;
}

export interface Preferences {
	preferences: { type: NotificationType; emailEnabled: boolean }[];
}

const PROFILE = ["me", "profile"] as const;
const PREFERENCES = ["me", "preferences"] as const;

export function useProfile() {
	return useQuery({ queryKey: PROFILE, queryFn: ({ signal }) => apiFetch<Profile>("/me/profile", { signal }) });
}

export function useUpdatePhone() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (phone: string | null) => apiFetch<Profile>("/me/profile", { method: "PATCH", body: { phone } }),
		onSuccess: (profile) => queryClient.setQueryData(PROFILE, profile),
	});
}

export function useChangePassword() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: ChangePasswordInput) => apiFetch<void>("/me/password", { method: "POST", body: input }),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: PROFILE }),
	});
}

export function usePreferences() {
	return useQuery({ queryKey: PREFERENCES, queryFn: ({ signal }) => apiFetch<Preferences>("/me/notification-preferences", { signal }) });
}

export function useSavePreferences() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: Preferences) => apiFetch<Preferences>("/me/notification-preferences", { method: "PUT", body: input }),
		onSuccess: (data) => queryClient.setQueryData(PREFERENCES, data),
	});
}
