import type { DispenseStatus } from "@shared/clinical";

/** Color de cada estado de entrega; el texto lo da `DISPENSE_STATUS_LABELS`. */
export const DISPENSE_TONES = { pending: "neutral", partial: "warning", complete: "success" } as const satisfies Record<
	DispenseStatus,
	string
>;
