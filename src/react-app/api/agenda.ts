/** Hooks de la agenda del médico (CU-09). */
import type { AgendaDay, AgendaWeek, DoctorAppointment } from "@shared/clinical";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

const AGENDA = ["agenda"] as const;
// Los botones dependen de la hora: se recargan cada minuto.
const REFRESH_MS = 60_000;

export function useAgendaDay(date: string) {
	return useQuery({
		queryKey: [...AGENDA, "day", date],
		queryFn: ({ signal }) => apiFetch<AgendaDay>(`/doctor/agenda?date=${date}`, { signal }),
		refetchInterval: REFRESH_MS,
	});
}

export function useAgendaWeek(date: string, enabled: boolean) {
	return useQuery({
		queryKey: [...AGENDA, "week", date],
		queryFn: ({ signal }) => apiFetch<AgendaWeek>(`/doctor/agenda/week?date=${date}`, { signal }),
		enabled,
	});
}

export function useWaiting() {
	return useQuery({
		queryKey: [...AGENDA, "waiting"],
		queryFn: ({ signal }) => apiFetch<{ items: DoctorAppointment[] }>("/doctor/waiting", { signal }),
		refetchInterval: REFRESH_MS,
	});
}

export type AttendancePath = "arrival" | "arrival/undo" | "no-show" | "no-show/undo";

export function useAttendance() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ id, path }: { id: string; path: AttendancePath }) =>
			apiFetch<DoctorAppointment>(`/doctor/appointments/${encodeURIComponent(id)}/${path}`, { method: "POST" }),
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: AGENDA });
		},
	});
}
