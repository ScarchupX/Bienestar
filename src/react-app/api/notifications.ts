/** Bandeja de notificaciones: se refresca cada 60 s y al recuperar el foco (SC-004). */
import type { NotificationList } from "@shared/notifications";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

const NOTIFICATIONS = ["notifications"] as const;

export function useNotifications(page: number) {
	return useQuery({
		queryKey: [...NOTIFICATIONS, page],
		queryFn: ({ signal }) => apiFetch<NotificationList>(`/me/notifications?page=${page}`, { signal }),
		placeholderData: keepPreviousData,
		refetchInterval: 60_000,
		refetchOnWindowFocus: "always",
	});
}

/** `null` marca todas. */
export function useMarkRead() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (id: string | null) =>
			apiFetch<void>(`/me/notifications/${id ? `${id}/read` : "read-all"}`, { method: "POST" }),
		onSettled: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS }),
	});
}
