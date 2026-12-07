/** Hooks de las citas del estudiante (CU-05 a CU-08). */
import type { Appointment, AppointmentList, AppointmentTab, StudentDashboard } from "@shared/appointments";
import type { BookInput, CancelInput, RescheduleInput } from "@shared/schemas/appointments";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

export const APPOINTMENTS = ["appointments"] as const;

/** Tras cualquier cambio de citas se recargan citas, inicio y disponibilidad. */
export function useInvalidateAppointments() {
	const queryClient = useQueryClient();
	return () => Promise.all([APPOINTMENTS, ["dashboard"], ["availability"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

export function useAppointments({ tab, q, page }: { tab: AppointmentTab; q: string; page: number }) {
	return useQuery({
		queryKey: [...APPOINTMENTS, "list", tab, q, page],
		queryFn: ({ signal }) => {
			const params = new URLSearchParams({ tab, page: String(page) });
			if (q) params.set("q", q);
			return apiFetch<AppointmentList>(`/me/appointments?${params}`, { signal });
		},
		placeholderData: keepPreviousData,
	});
}

export function useDashboard() {
	return useQuery({
		queryKey: ["dashboard"],
		queryFn: ({ signal }) => apiFetch<StudentDashboard>("/me/dashboard", { signal }),
	});
}

export function useAppointment(id: string) {
	return useQuery({
		queryKey: [...APPOINTMENTS, "detail", id],
		queryFn: ({ signal }) => apiFetch<Appointment>(`/me/appointments/${encodeURIComponent(id)}`, { signal }),
		enabled: Boolean(id),
	});
}

export function useBookAppointment() {
	const invalidate = useInvalidateAppointments();
	return useMutation({
		mutationFn: (input: BookInput) => apiFetch<Appointment>("/me/appointments", { method: "POST", body: input }),
		onSettled: () => {
			void invalidate();
		},
	});
}

export function useCancelAppointment() {
	const invalidate = useInvalidateAppointments();
	return useMutation({
		mutationFn: ({ id, input }: { id: string; input: CancelInput }) =>
			apiFetch<Appointment>(`/me/appointments/${id}/cancel`, { method: "POST", body: input }),
		onSettled: () => {
			void invalidate();
		},
	});
}

export function useRescheduleAppointment() {
	const invalidate = useInvalidateAppointments();
	return useMutation({
		mutationFn: ({ id, input }: { id: string; input: RescheduleInput }) =>
			apiFetch<Appointment>(`/me/appointments/${id}/reschedule`, { method: "POST", body: input }),
		onSettled: () => {
			void invalidate();
		},
	});
}
