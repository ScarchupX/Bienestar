/** Cuadrícula de bloques de 30 minutos con leyenda; el estado siempre va con texto e ícono (FR-010). */
import type { AvailabilityBlock, BlockState } from "@shared/appointments";
import { formatTime } from "@shared/datetime";
import { SHIFT_LABELS, type Shift } from "@shared/slots";
import { Ban, CheckCircle2, CircleDot, Lock, type LucideIcon } from "lucide-react";
import { cn } from "../lib/cn";

type SlotState = BlockState | "selected";

const STATES: Record<SlotState, { label: string; icon: LucideIcon; style: string }> = {
	available: { label: "Disponible", icon: CircleDot, style: "bg-exito-fondo text-exito-texto ring-exito-texto/30 hover:ring-2" },
	selected: { label: "Seleccionado", icon: CheckCircle2, style: "bg-guinda-700 text-blanco ring-guinda-900" },
	occupied: { label: "Ocupado", icon: Lock, style: "bg-chip-rosa text-guinda-800 ring-guinda-700/20 cursor-not-allowed" },
	unavailable: { label: "No disponible", icon: Ban, style: "bg-superficie-sutil text-texto-secundario ring-texto/15 cursor-not-allowed line-through" },
};

export function SlotLegend() {
	return (
		<ul aria-label="Leyenda" className="flex flex-wrap gap-3 text-xs text-texto-secundario">
			{(Object.keys(STATES) as SlotState[]).map((key) => {
				const { label, icon: Icon, style } = STATES[key];
				return (
					<li key={key} className="flex items-center gap-1.5">
						<span className={cn("grid size-5 place-items-center rounded ring-1", style)}>
							<Icon className="size-3" aria-hidden="true" />
						</span>
						{label}
					</li>
				);
			})}
		</ul>
	);
}

export function SlotGrid({
	blocks,
	selectedId,
	onSelect,
}: {
	blocks: AvailabilityBlock[];
	selectedId: string | undefined;
	onSelect: (block: AvailabilityBlock) => void;
}) {
	return (
		<div className="space-y-4">
			{(["morning", "afternoon"] as Shift[]).map((shift) => {
				const group = blocks.filter((block) => block.shift === shift);
				if (group.length === 0) return null;
				return (
					<div key={shift}>
						<h3 className="mb-2 font-sans text-sm font-semibold text-texto">{SHIFT_LABELS[shift]}</h3>
						<ul className="grid grid-cols-2 gap-2 md:grid-cols-4">
							{group.map((block) => {
								const selected = block.id === selectedId && block.state === "available";
								const { label, icon: Icon, style } = STATES[selected ? "selected" : block.state];
								return (
									<li key={block.id}>
										<button
											type="button"
											disabled={block.state !== "available"}
											aria-pressed={selected}
											onClick={() => onSelect(block)}
											className={cn("flex w-full flex-col items-center gap-0.5 rounded-lg px-2 py-2 ring-1", style)}
										>
											<span className="text-sm font-bold">
												{formatTime(block.startsAt)} - {formatTime(block.endsAt)}
											</span>{" "}
											<span className="flex items-center gap-1 text-xs font-semibold">
												<Icon className="size-3" aria-hidden="true" />
												{label}
											</span>
										</button>
									</li>
								);
							})}
						</ul>
					</div>
				);
			})}
		</div>
	);
}
