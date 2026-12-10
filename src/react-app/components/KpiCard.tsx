/** Indicador numérico de las pantallas del estudiante y del panel administrativo. */
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function KpiCard({ label, value, hint, icon: Icon }: { label: string; value: string | number; hint?: ReactNode; icon: LucideIcon }) {
	return (
		<div className="flex items-start justify-between gap-3 rounded-card bg-superficie p-4 shadow-card">
			<div>
				<p className="text-xs font-semibold tracking-wider text-texto-secundario uppercase">{label}</p>
				<p className="mt-1 font-serif text-2xl font-bold text-texto">{value}</p>
				{hint && <p className="text-xs text-texto-secundario">{hint}</p>}
			</div>
			<span className="grid size-10 shrink-0 place-items-center rounded-lg bg-chip-rosa text-guinda-700">
				<Icon className="size-5" aria-hidden="true" />
			</span>
		</div>
	);
}
