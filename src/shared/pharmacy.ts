/** Farmacia (CU-18; RN12): formas de respuesta y criterios de alerta. */
import type { DispenseStatus } from "./clinical";
import { DAY_MS } from "./datetime";

export const EXPIRING_DAYS = 90;

export type MovementType = "in" | "dispense" | "writeoff";
export const MOVEMENT_LABELS: Record<MovementType, string> = { in: "Ingreso", dispense: "Dispensación", writeoff: "Baja" };

export interface Lot {
	id: string;
	number: string;
	quantity: number;
	/** Fin exclusivo: las 00:00 de Lima del día siguiente al de vencimiento. */
	expiresAt: number;
	expiringSoon: boolean;
	expired: boolean;
}

export interface MedicationStock {
	id: string;
	code: string;
	name: string;
	presentation: string;
	minStock: number;
	version: number;
	/** Existencias de lotes no vencidos. */
	available: number;
	lowStock: boolean;
	lots: Lot[];
}

export interface MedicationList {
	items: MedicationStock[];
	meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface KardexEntry {
	createdAt: number;
	type: MovementType;
	lotNumber: string;
	quantity: number;
	balance: number;
	reference: string | null;
	actor: string | null;
}

export interface KardexList {
	items: KardexEntry[];
	meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export function lotFlags(quantity: number, expiresAt: number, now: number): Pick<Lot, "expiringSoon" | "expired"> {
	const expired = expiresAt <= now;
	return { expired, expiringSoon: !expired && quantity > 0 && expiresAt - now < EXPIRING_DAYS * DAY_MS };
}

/** Stock mínimo, por vencer o vencido con existencias (FR-017). */
export function hasAlert({ lowStock, lots }: Pick<MedicationStock, "lowStock" | "lots">): boolean {
	return lowStock || lots.some((lot) => lot.expiringSoon || (lot.expired && lot.quantity > 0));
}

/** Receta tal como la ve el administrador al dispensar: sin diagnóstico ni indicaciones (FR-026). */
export interface DispensablePrescription {
	id: string;
	code: string;
	issuedAt: number;
	annulled: boolean;
	dispenseStatus: DispenseStatus;
	student: { fullName: string; studentCode: string };
	doctor: { fullName: string; licenseNumber: string };
	items: {
		position: number;
		name: string;
		presentation: string;
		prescribed: number;
		delivered: number;
		pending: number;
		available: number;
	}[];
}
