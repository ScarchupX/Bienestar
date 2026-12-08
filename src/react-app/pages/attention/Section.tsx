/** Bloque numerado de la ficha (prototipo 06-portal-medico). */
import { useId, type ReactNode } from "react";

export function Section({ number, title, children }: { number: number; title: string; children: ReactNode }) {
	const titleId = useId();
	return (
		<section aria-labelledby={titleId} className="space-y-4 rounded-card bg-superficie p-5 shadow-card">
			<h2 id={titleId} className="flex items-center gap-3 font-serif text-xl font-bold text-texto">
				<span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-guinda-700 text-sm text-blanco">{number}</span>
				{title}
			</h2>
			{children}
		</section>
	);
}
