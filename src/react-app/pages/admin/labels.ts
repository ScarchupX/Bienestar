import type { UserStatus } from "@shared/schemas/users";
import { STATUS_LABELS } from "@shared/schemas/users";

export const STATUS_TONE: Record<UserStatus, "success" | "danger" | "neutral"> = {
	active: "success",
	suspended: "danger",
	inactive: "neutral",
};

export { STATUS_LABELS };
