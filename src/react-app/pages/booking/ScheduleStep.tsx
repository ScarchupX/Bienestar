/** Paso 2: cupos del mes, calendario y horarios del médico elegido (CU-04; FR-002). */
import type { AvailabilityBlock } from "@shared/appointments";
import { formatLongDate, limaToUtc, utcToLimaParts } from "@shared/datetime";
import { CalendarX } from "lucide-react";
import type { useAvailability } from "../../api/availability";
import { EmptyState } from "../../components/EmptyState";
import { SlotGrid, SlotLegend } from "../../components/SlotGrid";
import { WeekCalendar } from "../../components/WeekCalendar";

export function ScheduleStep({
	availability,
	weekStart,
	firstWeek,
	date,
	block,
	onWeekChange,
	onDateChange,
	onBlockChange,
}: {
	availability: ReturnType<typeof useAvailability>;
	weekStart: string;
	/** Primera semana reservable: no se puede retroceder más. */
	firstWeek: string;
	date: string;
	block: AvailabilityBlock | undefined;
	onWeekChange: (step: number) => void;
	onDateChange: (date: string) => void;
	onBlockChange: (block: AvailabilityBlock) => void;
}) {
	const days = availability.data?.days ?? [];
	const blockDate = block ? utcToLimaParts(block.startsAt).date : "";
	const day =
		days.find((item) => item.date === date) ??
		days.find((item) => item.date === blockDate) ??
		days.find((item) => item.freeCount > 0) ??
		days[0];
	const month = availability.data?.month;

	return (
		<div className="space-y-5">
			{availability.isError && (
				<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm text-guinda-800">
					{availability.error.message}
				</p>
			)}
			{month && (
				<div role="group" aria-label="Cupos del mes" className="grid grid-cols-2 gap-3">
					<div className="rounded-card bg-superficie p-4 shadow-card">
						<p className="text-sm text-texto-secundario">Disponibles</p>
						<p className="text-xs text-texto-secundario">En el mes mostrado</p>
						<p className="font-serif text-2xl font-bold text-exito-texto">{month.available}</p>
					</div>
					<div className="rounded-card bg-superficie p-4 shadow-card">
						<p className="text-sm text-texto-secundario">Ocupados</p>
						<p className="text-xs text-texto-secundario">En el mes mostrado</p>
						<p className="font-serif text-2xl font-bold text-guinda-700">{month.occupied}</p>
					</div>
				</div>
			)}

			<div className="space-y-5 rounded-card bg-superficie p-5 shadow-card">
				{!availability.data ? (
					<p role="status" className="text-sm text-texto-secundario">
						Cargando horarios…
					</p>
				) : (
					<>
						<WeekCalendar
							weekStart={weekStart}
							days={days}
							selected={day?.date}
							onSelect={onDateChange}
							onPrevious={() => onWeekChange(-1)}
							onNext={() => onWeekChange(1)}
							previousDisabled={weekStart <= firstWeek}
						/>
						{!days.some((item) => item.blocks.length > 0) ? (
							<EmptyState
								icon={<CalendarX className="size-8" />}
								title="No hay horarios disponibles"
								description="No hay programación para esta semana. Prueba con otra semana o con otro médico."
							/>
						) : (
							day && (
								<section aria-labelledby="horarios-dia" className="space-y-3">
									<div className="flex flex-wrap items-end justify-between gap-2">
										<div>
											<h3 id="horarios-dia" className="font-serif text-lg font-bold text-texto">
												Horarios para {formatLongDate(limaToUtc(day.date, 720))}
											</h3>
											<p className="text-sm text-texto-secundario">Franjas de 30 minutos en hora de Lima.</p>
										</div>
										<SlotLegend />
									</div>
									{day.blocks.length === 0 ? (
										<p className="text-sm text-texto-secundario">No hay atención este día.</p>
									) : (
										<SlotGrid blocks={day.blocks} selectedId={block?.id} onSelect={onBlockChange} />
									)}
								</section>
							)
						)}
					</>
				)}
				<p className="rounded-lg bg-superficie-sutil p-3 text-sm text-texto-secundario">
					La tolerancia de llegada es de 10 minutos. Preséntate con tu carné universitario y tu DNI.
				</p>
			</div>
		</div>
	);
}
