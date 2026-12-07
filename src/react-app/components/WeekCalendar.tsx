/** Calendario semanal con cupos libres por día (FR-009). */
import type { AvailabilityDay } from "@shared/appointments";
import { limaToUtc } from "@shared/datetime";
import { WEEKDAY_LABELS } from "@shared/slots";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "../lib/cn";

const monthFormat = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", month: "long", year: "numeric" });

function dayLabel(day: AvailabilityDay): string {
	if (day.state === "full") return "Agotado";
	return day.freeCount === 1 ? "1 libre" : `${day.freeCount} libres`;
}

export function WeekCalendar({
	weekStart,
	days,
	selected,
	onSelect,
	onPrevious,
	onNext,
	previousDisabled,
}: {
	weekStart: string;
	days: AvailabilityDay[];
	selected: string | undefined;
	onSelect: (date: string) => void;
	onPrevious: () => void;
	onNext: () => void;
	previousDisabled: boolean;
}) {
	const month = monthFormat.format(limaToUtc(weekStart, 720));
	const arrow = "rounded-lg bg-superficie-sutil p-2 text-texto ring-1 ring-texto/15 hover:bg-fondo disabled:cursor-not-allowed disabled:opacity-40";
	return (
		<section aria-labelledby="calendario-turnos">
			<div className="flex items-center justify-between gap-2">
				<h2 id="calendario-turnos" className="font-serif text-lg font-bold text-texto">
					Calendario de Turnos • <span className="first-letter:uppercase">{month}</span>
				</h2>
				<div className="flex gap-2">
					<button type="button" className={arrow} onClick={onPrevious} disabled={previousDisabled} aria-label="Semana anterior">
						<ChevronLeft className="size-4" aria-hidden="true" />
					</button>
					<button type="button" className={arrow} onClick={onNext} aria-label="Semana siguiente">
						<ChevronRight className="size-4" aria-hidden="true" />
					</button>
				</div>
			</div>
			<ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
				{days.map((day, index) => {
					const active = day.date === selected;
					return (
						<li key={day.date}>
							<button
								type="button"
								aria-pressed={active}
								onClick={() => onSelect(day.date)}
								className={cn(
									"flex w-full flex-col items-center rounded-lg px-2 py-2.5 ring-1",
									active ? "bg-guinda-700 text-blanco ring-guinda-700" : "bg-superficie-sutil text-texto ring-texto/15 hover:bg-fondo",
								)}
							>
								<span className="text-xs font-semibold uppercase">{WEEKDAY_LABELS[index]!.slice(0, 3)}</span>
								<span className="font-serif text-xl font-bold">{Number(day.date.slice(8))}</span>
								<span className="text-xs">{day.state === "none" ? "Sin atención" : dayLabel(day)}</span>
							</button>
						</li>
					);
				})}
			</ul>
		</section>
	);
}
