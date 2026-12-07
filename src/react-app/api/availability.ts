/** Hooks de la consulta de horarios (CU-04). */
import type { Availability, SpecialtyWithDoctors } from "@shared/appointments";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiFetch } from "./client";

export function useSpecialties() {
	return useQuery({
		queryKey: ["specialties"],
		queryFn: ({ signal }) => apiFetch<{ items: SpecialtyWithDoctors[] }>("/specialties", { signal }),
	});
}

export function useAvailability(doctorId: string, weekStart: string, appointmentId?: string) {
	return useQuery({
		queryKey: ["availability", doctorId, weekStart, appointmentId ?? null],
		queryFn: ({ signal }) => {
			const params = new URLSearchParams({ doctorId, weekStart, month: weekStart.slice(0, 7) });
			if (appointmentId) params.set("appointmentId", appointmentId);
			return apiFetch<Availability>(`/availability?${params}`, { signal });
		},
		enabled: Boolean(doctorId),
		placeholderData: keepPreviousData,
		staleTime: 0,
	});
}
