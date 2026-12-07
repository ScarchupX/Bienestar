/** Hooks de administración (CU-03): usuarios, catálogos, eventos y bandeja simulada. */
import type { Role } from "@shared/roles";
import type { CreateUserInput, UpdateUserInput, UserStatus } from "@shared/schemas/users";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

export interface PageMeta {
	page: number;
	pageSize: number;
	total: number;
	totalPages: number;
}

export interface UserRow {
	id: string;
	fullName: string;
	initials: string;
	email: string;
	dni: string;
	code: string | null;
	role: Role;
	roleLabel: string;
	affiliation: { title: string; subtitle: string | null };
	status: UserStatus;
	activationPending: boolean;
	version: number;
}

export interface UserDetail extends UserRow {
	firstNames: string;
	lastNames: string;
	phone: string | null;
	statusReason: string | null;
	statusChangedAt: number | null;
	createdAt: number;
	studentCode?: string;
	schoolId?: string;
	cmp?: string;
	specialtyId?: string;
	position?: string;
}

export interface UserList {
	items: UserRow[];
	meta: PageMeta;
	counts: { all: number; student: number; doctor: number; admin: number };
}

export interface Catalogs {
	specialties: { id: string; name: string; bookable: boolean }[];
	schools: { id: string; name: string; faculty: string }[];
}

export interface SecurityEvent {
	id: string;
	type: string;
	typeLabel: string;
	occurredAt: number;
	actor: { id: string; fullName: string } | null;
	detail: string | null;
}

export interface OutboxItem {
	id: string;
	toEmail: string;
	subject: string;
	containsLink: boolean;
	createdAt: number;
}

export interface OutboxMessage extends OutboxItem {
	bodyText: string;
}

export interface UserListParams {
	role?: Role;
	q?: string;
	page: number;
}

const ADMIN = ["admin"] as const;
const USERS = [...ADMIN, "users"] as const;
const OUTBOX = [...ADMIN, "outbox"] as const;

function query(params: Record<string, string | number | undefined>): string {
	const search = new URLSearchParams();
	for (const [key, value] of Object.entries(params)) {
		if (value !== undefined && value !== "") search.set(key, String(value));
	}
	return search.toString();
}

export function useUsers(params: UserListParams) {
	return useQuery({
		queryKey: [...USERS, "list", params],
		queryFn: ({ signal }) => apiFetch<UserList>(`/admin/users?${query({ ...params })}`, { signal }),
		placeholderData: keepPreviousData,
	});
}

export function useCatalogs() {
	return useQuery({
		queryKey: [...ADMIN, "catalogs"],
		queryFn: ({ signal }) => apiFetch<Catalogs>("/admin/catalogs", { signal }),
		staleTime: 10 * 60 * 1000,
	});
}

export function useUserDetail(id: string | null) {
	return useQuery({
		queryKey: [...USERS, "detail", id],
		queryFn: ({ signal }) => apiFetch<UserDetail>(`/admin/users/${id}`, { signal }),
		enabled: Boolean(id),
		staleTime: 0,
	});
}

export function useSecurityEvents(id: string | null, page: number) {
	return useQuery({
		queryKey: [...USERS, "events", id, page],
		queryFn: ({ signal }) =>
			apiFetch<{ items: SecurityEvent[]; meta: PageMeta }>(`/admin/users/${id}/security-events?page=${page}`, { signal }),
		enabled: Boolean(id),
		placeholderData: keepPreviousData,
	});
}

export function useOutbox(page: number) {
	return useQuery({
		queryKey: [...OUTBOX, "list", page],
		queryFn: ({ signal }) => apiFetch<{ items: OutboxItem[]; meta: PageMeta }>(`/admin/outbox?page=${page}`, { signal }),
		placeholderData: keepPreviousData,
	});
}

export function useOutboxMessage(id: string | null) {
	return useQuery({
		queryKey: [...OUTBOX, "message", id],
		queryFn: ({ signal }) => apiFetch<OutboxMessage>(`/admin/outbox/${id}`, { signal }),
		enabled: Boolean(id),
		staleTime: Infinity,
	});
}

/** Tras cualquier cambio se recargan la lista, el detalle, los eventos y la bandeja. */
function useInvalidateAdmin() {
	const queryClient = useQueryClient();
	return () => {
		void queryClient.invalidateQueries({ queryKey: USERS });
		void queryClient.invalidateQueries({ queryKey: OUTBOX });
	};
}

export function useCreateUser() {
	const invalidate = useInvalidateAdmin();
	return useMutation({
		mutationFn: (input: CreateUserInput) => apiFetch<UserDetail>("/admin/users", { method: "POST", body: input }),
		onSuccess: invalidate,
	});
}

export function useUpdateUser() {
	const invalidate = useInvalidateAdmin();
	return useMutation({
		mutationFn: ({ id, input }: { id: string; input: UpdateUserInput }) =>
			apiFetch<UserDetail>(`/admin/users/${id}`, { method: "PATCH", body: input }),
		onSettled: invalidate,
	});
}

export function useChangeStatus() {
	const invalidate = useInvalidateAdmin();
	return useMutation({
		mutationFn: ({ id, status, reason, version }: { id: string; status: UserStatus; reason?: string; version: number }) =>
			apiFetch<UserDetail>(`/admin/users/${id}/status`, { method: "POST", body: { status, reason, version } }),
		onSettled: invalidate,
	});
}

export function useSendLink() {
	const invalidate = useInvalidateAdmin();
	return useMutation({
		mutationFn: ({ id, type }: { id: string; type: "activation" | "reset" }) =>
			apiFetch<void>(`/admin/users/${id}/${type === "activation" ? "activation-link" : "reset-link"}`, { method: "POST" }),
		onSettled: invalidate,
	});
}
