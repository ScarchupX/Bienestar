/** Reportes de la DBU (CU-16). */
import type { ReportKind, Reports } from "@shared/reports";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { API_BASE, apiFetch } from "./client";

export function useReport<K extends ReportKind>(kind: K, search: string, enabled: boolean) {
	return useQuery({
		queryKey: ["admin", "reports", kind, search],
		queryFn: ({ signal }) => apiFetch<Reports[K]>(`/admin/reports/${kind}?${search}`, { signal }),
		enabled,
		// Solo se conserva lo anterior del mismo reporte: las formas son distintas.
		placeholderData: (previous, query) => (query?.queryKey[2] === kind ? keepPreviousData(previous) : undefined),
	});
}

export const reportCsvUrl = (kind: ReportKind, search: string) => `${API_BASE}/admin/reports/${kind}?${search}&format=csv`;
