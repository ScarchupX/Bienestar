/** Sesión del usuario: consulta, login, logout y cuentas demo (CU-01; FR-001 a FR-008). */
import type { Role } from "@shared/roles";
import type { LoginInput } from "@shared/schemas/auth";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { apiFetch } from "./client";

export interface SessionUser {
	id: string;
	email: string;
	role: Role;
	roleLabel: string;
	firstNames: string;
	lastNames: string;
	initials: string;
	subtitle: string | null;
	code: string | null;
}

export interface SessionData {
	user: SessionUser;
	homePath: string;
}

export interface DemoAccount {
	role: Role;
	displayName: string;
	email: string;
	password: string;
	detail: string;
}

export const SESSION_KEY = ["session"] as const;

export const sessionQuery = queryOptions({
	queryKey: SESSION_KEY,
	queryFn: ({ signal }) => apiFetch<SessionData>("/auth/session", { signal, skipSessionHandler: true }),
	staleTime: 5 * 60 * 1000,
	retry: false,
});

/** Sesión actual. Dentro de las rutas protegidas siempre existe (la carga el `loader`). */
export function useSession() {
	return useQuery(sessionQuery);
}

export function useLogin() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: LoginInput) =>
			apiFetch<SessionData>("/auth/login", { method: "POST", body: input, skipSessionHandler: true }),
		onSuccess: (data) => {
			queryClient.clear();
			queryClient.setQueryData(SESSION_KEY, data);
		},
	});
}

/** Cierra la sesión, vacía la caché y reemplaza el historial con `/login` (FR-006, T067). */
export function useLogout() {
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	return useMutation({
		mutationFn: () => apiFetch<void>("/auth/logout", { method: "POST", skipSessionHandler: true }),
		onSettled: () => {
			queryClient.clear();
			navigate("/login", { replace: true });
		},
	});
}

/** Cuentas del panel "Accesos de Prueba"; 404 fuera de demo → `null`. */
export function useDemoAccounts() {
	return useQuery({
		queryKey: ["demo-accounts"],
		queryFn: async ({ signal }) => {
			try {
				return (await apiFetch<{ accounts: DemoAccount[] }>("/demo/accounts", { signal })).accounts;
			} catch {
				return null;
			}
		},
		staleTime: Infinity,
		retry: false,
	});
}

/** Solicitud de recuperación de contraseña: la respuesta siempre es neutra (FR-021). */
export function useRequestPasswordReset() {
	return useMutation({
		mutationFn: (email: string) =>
			apiFetch<{ message: string }>("/auth/password-reset", { method: "POST", body: { email }, skipSessionHandler: true }),
	});
}
