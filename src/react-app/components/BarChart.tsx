/** Barras horizontales con HTML y CSS; cada una lleva su valor escrito (FR-024, WCAG 1.4.1). */
import type { NamedTotal } from "@shared/reports";
import { useId } from "react";

export function BarChart({ title, items }: { title: string; items: NamedTotal[] }) {
	const titleId = useId();
	const max = Math.max(1, ...items.map((item) => item.total));
	return (
		<div className="min-w-0 break-inside-avoid">
			<h3 id={titleId} className="mb-2 text-sm font-bold text-texto">
				{title}
			</h3>
			<ul aria-labelledby={titleId} className="space-y-1.5">
				{items.map((item) => (
					<li key={item.name} className="text-xs text-texto">
						<span className="flex justify-between gap-2">
							<span className="min-w-0 break-words">{item.name}</span>
							<strong>{item.total}</strong>
						</span>
						<span className="mt-0.5 block h-2 rounded-full bg-superficie-sutil" aria-hidden="true">
							<span
								className="block h-full rounded-full bg-guinda-700 [print-color-adjust:exact]"
								style={{ width: `${(item.total / max) * 100}%` }}
							/>
						</span>
					</li>
				))}
			</ul>
		</div>
	);
}
