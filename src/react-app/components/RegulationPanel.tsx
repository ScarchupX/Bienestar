/** "Reglamento de Bienestar" y aviso de urgencias (FR-034). El texto es único: shared/appointments. */
import { REGULATION, URGENCY_NOTICE } from "@shared/appointments";
import { BadgeCheck, CalendarClock, Clock, FileCheck, IdCard, ShieldCheck, Siren, TriangleAlert, type LucideIcon } from "lucide-react";
import { useId } from "react";

/** Mismo orden que REGULATION. */
const ICONS: LucideIcon[] = [CalendarClock, TriangleAlert, Clock, FileCheck, IdCard, BadgeCheck];

export function RegulationPanel() {
	const titleId = useId();
	return (
		<div className="space-y-4">
			<section aria-labelledby={titleId} className="rounded-card bg-superficie p-5 shadow-card">
				<h2 id={titleId} className="flex items-center gap-2 font-serif text-lg font-bold text-texto">
					<ShieldCheck className="size-5 text-guinda-700" aria-hidden="true" />
					Reglamento de Bienestar
				</h2>
				<ul className="mt-3 space-y-3">
					{REGULATION.map((item, index) => {
						const Icon = ICONS[index] ?? ShieldCheck;
						return (
							<li key={item.title} className="flex gap-2.5 text-sm">
								<Icon className="mt-0.5 size-4 shrink-0 text-guinda-700" aria-hidden="true" />
								<div>
									<p className="font-semibold text-texto">{item.title}</p>
									<p className="text-texto-secundario">{item.text}</p>
								</div>
							</li>
						);
					})}
				</ul>
			</section>
			<p className="flex gap-3 rounded-card bg-degradado-guinda p-5 text-sm font-semibold text-blanco shadow-card">
				<Siren className="size-5 shrink-0" aria-hidden="true" />
				{URGENCY_NOTICE}
			</p>
		</div>
	);
}
