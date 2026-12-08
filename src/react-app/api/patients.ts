/** Hooks de los pacientes del médico (CU-13). */
import type { Antecedents, ClinicalRecord, Patient } from "@shared/clinical";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

export function usePatientSearch(term: string) {
	return useQuery({
		queryKey: ["patients", term],
		queryFn: ({ signal }) => apiFetch<{ items: Patient[] }>(`/doctor/patients?q=${encodeURIComponent(term)}`, { signal }),
		gcTime: 0,
		placeholderData: keepPreviousData,
	});
}

export function usePatientRecord(studentId: string, page: number) {
	return useQuery({
		queryKey: ["patient-record", studentId, page],
		queryFn: ({ signal }) =>
			apiFetch<ClinicalRecord>(`/doctor/patients/${encodeURIComponent(studentId)}/record?page=${page}`, { signal }),
		// Cada apertura queda registrada: no se repite sola ni se conserva en memoria.
		gcTime: 0,
		staleTime: Infinity,
		refetchOnWindowFocus: false,
		placeholderData: keepPreviousData,
	});
}

export function useUpdateAntecedents(studentId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (body: unknown) =>
			apiFetch<Antecedents>(`/doctor/patients/${encodeURIComponent(studentId)}/antecedents`, { method: "PUT", body }),
		onSettled: () => queryClient.invalidateQueries({ queryKey: ["patient-record", studentId] }),
	});
}
