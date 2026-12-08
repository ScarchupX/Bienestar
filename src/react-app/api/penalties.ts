/** Penalidades e inasistencias del panel (CU-10). */
import type { AdminAbsenceList, AdminPenaltyList, PenaltyStatus } from "@shared/penalties";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

const PENALTIES = ["admin", "penalties"] as const;
const ABSENCES = ["admin", "absences"] as const;

export function usePenalties(status: PenaltyStatus | "", page: number) {
	return useQuery({
		queryKey: [...PENALTIES, status, page],
		queryFn: ({ signal }) =>
			apiFetch<AdminPenaltyList>(`/admin/penalties?page=${page}${status ? `&status=${status}` : ""}`, { signal }),
		placeholderData: keepPreviousData,
	});
}

export function useAbsences(page: number) {
	return useQuery({
		queryKey: [...ABSENCES, page],
		queryFn: ({ signal }) => apiFetch<AdminAbsenceList>(`/admin/absences?page=${page}`, { signal }),
		placeholderData: keepPreviousData,
	});
}

/** Cada operación puede crear o cerrar penalidades: se recargan ambas listas, también si falla. */
function useResolution<TInput, TOutput>(request: (input: TInput) => Promise<TOutput>) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: request,
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: PENALTIES });
			void queryClient.invalidateQueries({ queryKey: ABSENCES });
		},
	});
}

export const useRevokePenalty = () =>
	useResolution(({ id, reason }: { id: string; reason: string }) =>
		apiFetch(`/admin/penalties/${id}/revoke`, { method: "POST", body: { reason } }),
	);

export const useConfirmAbsence = () =>
	useResolution((id: string) => apiFetch<{ penaltyCreated: boolean }>(`/admin/absences/${id}/confirm`, { method: "POST" }));

export const useJustifyAbsence = () =>
	useResolution(({ id, reason }: { id: string; reason: string }) =>
		apiFetch<void>(`/admin/absences/${id}/justify`, { method: "POST", body: { reason } }),
	);
