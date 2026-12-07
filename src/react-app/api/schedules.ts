/** Hooks de la gestión de horarios (CU-15). */
import type { AgendaBlock, Closure, Schedule, ScheduleCatalogs } from "@shared/schedules";
import type { ClosureInput, ScheduleDeactivateInput, ScheduleInput, ScheduleUpdateInput } from "@shared/schemas/schedules";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

const SCHEDULES = ["admin", "schedules"] as const;

export function useScheduleCatalogs() {
	return useQuery({
		queryKey: [...SCHEDULES, "catalogs"],
		queryFn: ({ signal }) => apiFetch<ScheduleCatalogs>("/admin/schedule-catalogs", { signal }),
	});
}

export function useSchedules(doctorId: string) {
	return useQuery({
		queryKey: [...SCHEDULES, "list", doctorId],
		queryFn: ({ signal }) => apiFetch<{ items: Schedule[] }>(`/admin/schedules?doctorId=${encodeURIComponent(doctorId)}`, { signal }),
		enabled: Boolean(doctorId),
	});
}

export function useAgenda(doctorId: string, weekStart: string) {
	return useQuery({
		queryKey: [...SCHEDULES, "agenda", doctorId, weekStart],
		queryFn: ({ signal }) =>
			apiFetch<{ blocks: AgendaBlock[] }>(`/admin/agenda?doctorId=${encodeURIComponent(doctorId)}&weekStart=${weekStart}`, { signal }),
		enabled: Boolean(doctorId),
		placeholderData: keepPreviousData,
	});
}

export function useClosures() {
	return useQuery({
		queryKey: [...SCHEDULES, "closures"],
		queryFn: ({ signal }) => apiFetch<{ items: Closure[] }>("/admin/closures", { signal }),
	});
}

function useInvalidateSchedules() {
	const queryClient = useQueryClient();
	return () => queryClient.invalidateQueries({ queryKey: SCHEDULES });
}

export function useCreateSchedule() {
	const invalidate = useInvalidateSchedules();
	return useMutation({
		mutationFn: (input: ScheduleInput) =>
			apiFetch<{ schedule: Schedule; generatedBlocks: number }>("/admin/schedules", { method: "POST", body: input }),
		onSettled: invalidate,
	});
}

export function useUpdateSchedule() {
	const invalidate = useInvalidateSchedules();
	return useMutation({
		mutationFn: ({ id, input }: { id: string; input: ScheduleUpdateInput }) =>
			apiFetch<Schedule>(`/admin/schedules/${id}`, { method: "PATCH", body: input }),
		onSettled: invalidate,
	});
}

export function useDeactivateSchedule() {
	const invalidate = useInvalidateSchedules();
	return useMutation({
		mutationFn: ({ id, input }: { id: string; input: ScheduleDeactivateInput }) =>
			apiFetch<void>(`/admin/schedules/${id}/deactivate`, { method: "POST", body: input }),
		onSettled: invalidate,
	});
}

export function useCreateClosure() {
	const invalidate = useInvalidateSchedules();
	return useMutation({
		mutationFn: (input: ClosureInput) => apiFetch<{ id: string }>("/admin/closures", { method: "POST", body: input }),
		onSettled: invalidate,
	});
}

export function useReopen() {
	const invalidate = useInvalidateSchedules();
	return useMutation({
		mutationFn: ({ kind, id }: { kind: "closures" | "blocks"; id: string }) =>
			apiFetch<void>(`/admin/${kind}/${id}/reopen`, { method: "POST" }),
		onSettled: invalidate,
	});
}
