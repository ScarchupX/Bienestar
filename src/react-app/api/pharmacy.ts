/** Inventario de la farmacia (CU-18). */
import type { DispensablePrescription, KardexList, MedicationList, MedicationStock } from "@shared/pharmacy";
import type {
	DispenseInput,
	LotInput,
	MedicationInput,
	MedicationUpdateInput,
	PrescriptionLookupInput,
	WriteoffInput,
} from "@shared/schemas/dbu";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { API_BASE, apiFetch } from "./client";

const PHARMACY = ["admin", "pharmacy"] as const;

export function useMedications({ q, alert, page }: { q: string; alert: boolean; page: number }) {
	const search = new URLSearchParams({ page: String(page) });
	if (q.trim()) search.set("q", q.trim());
	if (alert) search.set("alert", "true");
	return useQuery({
		queryKey: [...PHARMACY, "list", search.toString()],
		queryFn: ({ signal }) => apiFetch<MedicationList>(`/admin/medications?${search}`, { signal }),
		placeholderData: keepPreviousData,
	});
}

export function useKardex(id: string, page: number) {
	return useQuery({
		queryKey: [...PHARMACY, "kardex", id, page],
		queryFn: ({ signal }) => apiFetch<KardexList>(`/admin/medications/${id}/kardex?page=${page}`, { signal }),
		placeholderData: keepPreviousData,
	});
}

export const kardexCsvUrl = (id: string) => `${API_BASE}/admin/medications/${id}/kardex?format=csv`;

/** Tras cada cambio, también si falla, se recarga el inventario. */
export function usePharmacyMutation<TInput, TResult>(request: (input: TInput) => Promise<TResult>) {
	const queryClient = useQueryClient();
	return useMutation({ mutationFn: request, onSettled: () => queryClient.invalidateQueries({ queryKey: PHARMACY }) });
}

export const saveMedication = ({ id, input }: { id?: string; input: MedicationInput | MedicationUpdateInput }) =>
	apiFetch<MedicationStock>(id ? `/admin/medications/${id}` : "/admin/medications", { method: id ? "PUT" : "POST", body: input });

export const addLot = ({ medicationId, input }: { medicationId: string; input: LotInput }) =>
	apiFetch<MedicationStock>(`/admin/medications/${medicationId}/lots`, { method: "POST", body: input });

export const writeOffLot = ({ lotId, input }: { lotId: string; input: WriteoffInput }) =>
	apiFetch<MedicationStock>(`/admin/lots/${lotId}/writeoff`, { method: "POST", body: input });

export const lookupPrescription = (input: PrescriptionLookupInput) =>
	apiFetch<DispensablePrescription>("/admin/prescriptions/lookup", { method: "POST", body: input });

export const dispensePrescription = ({ id, input }: { id: string; input: DispenseInput }) =>
	apiFetch<DispensablePrescription>(`/admin/prescriptions/${id}/dispense`, { method: "POST", body: input });
