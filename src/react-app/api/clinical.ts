/** Hooks de consultas guardadas y recetas (CU-13, CU-17). */
import type { Addendum, ClinicalRecord, Consultation, Prescription, PrintablePrescription } from "@shared/clinical";
import type { Role } from "@shared/roles";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

// Datos clínicos: no se conservan en memoria al salir de la pantalla.
const FRESH = { gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false } as const;

export function useMyRecord(page: number) {
	return useQuery({
		queryKey: ["my-record", page],
		queryFn: ({ signal }) => apiFetch<ClinicalRecord>(`/me/clinical-record?page=${page}`, { signal }),
		gcTime: 0,
		placeholderData: keepPreviousData,
	});
}

export function useMyPrescriptions(enabled: boolean) {
	return useQuery({
		queryKey: ["my-prescriptions"],
		queryFn: ({ signal }) => apiFetch<{ items: Prescription[] }>("/me/prescriptions", { signal }),
		gcTime: 0,
		enabled,
	});
}

export function useConsultation(id: string) {
	return useQuery({
		queryKey: ["consultation", id],
		queryFn: ({ signal }) => apiFetch<Consultation>(`/doctor/consultations/${encodeURIComponent(id)}`, { signal }),
		...FRESH,
	});
}

export function usePrescription(id: string, role: Role | undefined) {
	return useQuery({
		queryKey: ["prescription", id, role],
		queryFn: ({ signal }) =>
			apiFetch<PrintablePrescription>(`/${role === "doctor" ? "doctor" : "me"}/prescriptions/${encodeURIComponent(id)}`, { signal }),
		enabled: Boolean(role),
		...FRESH,
	});
}

function useConsultationMutation<T, R = Prescription>(consultationId: string, mutationFn: (input: T) => Promise<R>) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn,
		// El historial del paciente muestra lo mismo: también se vuelve a leer.
		onSettled: () =>
			Promise.all([
				queryClient.invalidateQueries({ queryKey: ["consultation", consultationId] }),
				queryClient.invalidateQueries({ queryKey: ["patient-record"] }),
			]),
	});
}

export function useIssuePrescription(consultationId: string) {
	return useConsultationMutation(consultationId, (body: unknown) =>
		apiFetch<Prescription>(`/doctor/consultations/${encodeURIComponent(consultationId)}/prescriptions`, { method: "POST", body }),
	);
}

export function useAnnulPrescription(consultationId: string) {
	return useConsultationMutation(consultationId, ({ id, reason }: { id: string; reason: string }) =>
		apiFetch<Prescription>(`/doctor/prescriptions/${encodeURIComponent(id)}/annul`, { method: "POST", body: { reason } }),
	);
}

export function useAddAddendum(consultationId: string) {
	return useConsultationMutation(consultationId, (body: { text: string }) =>
		apiFetch<Addendum>(`/doctor/consultations/${encodeURIComponent(consultationId)}/addenda`, { method: "POST", body }),
	);
}
