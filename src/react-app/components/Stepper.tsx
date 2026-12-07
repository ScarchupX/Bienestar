/** Pasos del asistente de reserva; el estado va en texto, no solo en color. */
import { cn } from "../lib/cn";

export function Stepper({
	steps,
	details = [],
	current,
	label,
}: {
	steps: string[];
	/** Texto bajo cada paso: lo ya elegido o lo que falta. */
	details?: string[];
	current: number;
	label: string;
}) {
	return (
		<ol aria-label={label} className="grid gap-2 sm:grid-cols-3">
			{steps.map((step, index) => {
				const number = index + 1;
				const active = number === current;
				const state = active ? "En curso" : number < current ? "Listo" : number === steps.length ? "Final" : "Pendiente";
				return (
					<li
						key={step}
						aria-current={active ? "step" : undefined}
						className={cn("rounded-card px-4 py-3 shadow-card", active ? "bg-guinda-700 text-blanco" : "bg-superficie text-texto")}
					>
						<p className={cn("text-xs font-semibold tracking-wider uppercase", !active && "text-texto-secundario")}>
							Paso {number} • {state}
						</p>
						<p className="font-semibold">{step}</p>
						{details[index] && <p className={cn("text-sm", !active && "text-texto-secundario")}>{details[index]}</p>}
					</li>
				);
			})}
		</ol>
	);
}
