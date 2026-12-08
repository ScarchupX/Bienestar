import type { AdminDashboard } from "@shared/dashboard";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./client";

export function useDashboard() {
	return useQuery({
		queryKey: ["admin", "dashboard"],
		queryFn: ({ signal }) => apiFetch<AdminDashboard>("/admin/dashboard", { signal }),
	});
}
