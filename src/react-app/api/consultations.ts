/** Hooks de la ficha de atención y de las constancias (CU-12). */
import type { AttentionForm, ClinicalCatalogs, PrintableCertificate, SavedConsultation } from "@shared/clinical";
import type { Role } from "@shared/roles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

// Datos clínicos: no se conservan en memoria al salir de la pantalla.
const FRESH = { gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false } as const;

export function useAttentionForm(appointmentId: string) {
	return useQuery({
		queryKey: ["attention", appointmentId],
		queryFn: ({ signal }) => apiFetch<AttentionForm>(`/doctor/appointments/${encodeURIComponent(appointmentId)}/attention`, { signal }),
		...FRESH,
	});
}

export function useClinicalCatalogs() {
	return useQuery({
		queryKey: ["clinical-catalogs"],
		queryFn: ({ signal }) => apiFetch<ClinicalCatalogs>("/doctor/clinical-catalogs", { signal }),
		staleTime: 60_000,
	});
}

export function useSaveConsultation(appointmentId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (body: unknown) =>
			apiFetch<SavedConsultation>(`/doctor/appointments/${encodeURIComponent(appointmentId)}/consultation`, { method: "POST", body }),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["agenda"] }),
	});
}

export function useCertificate(id: string, role: Role | undefined) {
	return useQuery({
		queryKey: ["certificate", id, role],
		queryFn: ({ signal }) =>
			apiFetch<PrintableCertificate>(`/${role === "doctor" ? "doctor" : "me"}/rest-certificates/${encodeURIComponent(id)}`, { signal }),
		enabled: Boolean(role),
		...FRESH,
	});
}
