/** Agenda semanal de un médico con el estado de cada bloque (FR-006). */
import { addLimaDays, formatDate, formatTime, limaToUtc, limaWeekStart, utcToLimaParts } from "@shared/datetime";
import type { AgendaBlock } from "@shared/schedules";
import { WEEKDAY_LABELS } from "@shared/slots";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { useAgenda } from "../../api/schedules";
import { Button } from "../../components/Button";
import { StatusChip } from "../../components/StatusChip";

const STATE = {
	available: { label: "Disponible", tone: "success" },
	occupied: { label: "Ocupado", tone: "brand" },
	unavailable: { label: "No disponible", tone: "neutral" },
} as const;

export function AgendaWeek({ doctorId, renderActions }: { doctorId: string; renderActions?: (block: AgendaBlock) => React.ReactNode }) {
	const [weekStart, setWeekStart] = useState(() => limaWeekStart(Date.now()));
	const agenda = useAgenda(doctorId, weekStart);
	const blocks = agenda.data?.blocks ?? [];
	const days = [0, 1, 2, 3, 4, 5]
		.map((offset) => addLimaDays(weekStart, offset))
		.map((date) => ({ date, blocks: blocks.filter((block) => utcToLimaParts(block.startsAt).date === date) }));

	return (
		<div>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2 className="font-serif text-lg font-semibold text-texto">Semana del {formatDate(limaToUtc(weekStart))}</h2>
				<div className="flex gap-2">
					<Button variant="secondary" className="px-3 py-1.5 text-sm" icon={<ChevronLeft className="size-4" aria-hidden="true" />} onClick={() => setWeekStart(addLimaDays(weekStart, -7))}>
						Semana anterior
					</Button>
					<Button variant="secondary" className="px-3 py-1.5 text-sm" icon={<ChevronRight className="size-4" aria-hidden="true" />} onClick={() => setWeekStart(addLimaDays(weekStart, 7))}>
						Semana siguiente
					</Button>
				</div>
			</div>
			{agenda.isError && (
				<p role="alert" className="mt-3 rounded-lg bg-chip-alerta px-4 py-3 text-sm text-guinda-800">
					{agenda.error.message}
				</p>
			)}
			{agenda.data && blocks.length === 0 ? (
				<p className="mt-3 text-sm text-texto-secundario">No hay bloques publicados en esta semana.</p>
			) : (
				<div className="mt-3 grid gap-3 md:grid-cols-3 xl:grid-cols-6">
					{days.map((day, index) => (
						<section key={day.date} aria-label={`${WEEKDAY_LABELS[index]} ${formatDate(limaToUtc(day.date))}`} className="rounded-lg bg-superficie-sutil p-2">
							<h3 className="font-sans text-sm font-semibold text-texto">
								{WEEKDAY_LABELS[index]} {formatDate(limaToUtc(day.date)).slice(0, 5)}
							</h3>
							{day.blocks.length === 0 && <p className="mt-1 text-xs text-texto-secundario">Sin atención</p>}
							<ul className="mt-1 space-y-1">
								{day.blocks.map((block) => (
									<li key={block.id} className="rounded-md bg-superficie p-2 text-xs">
										<div className="flex items-center justify-between gap-1">
											<span className="font-semibold">{formatTime(block.startsAt)}</span>
											<StatusChip label={STATE[block.state].label} tone={STATE[block.state].tone} />
										</div>
										{block.appointment && (
											<p className="mt-1 text-texto-secundario">
												{block.appointment.studentName} · {block.appointment.studentCode} · {block.appointment.code}
											</p>
										)}
										{block.closureReason && <p className="mt-1 text-texto-secundario">Cerrado: {block.closureReason}</p>}
										{renderActions?.(block)}
									</li>
								))}
							</ul>
						</section>
					))}
				</div>
			)}
		</div>
	);
}
