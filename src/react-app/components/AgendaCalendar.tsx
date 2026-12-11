/** Semana del médico: días en columnas, horas en filas; en celular, un día (CU-09; FR-012 a FR-015). */
import { APPOINTMENT_STATUS_LABELS } from "@shared/appointments";
import type { AgendaSlot, AgendaWeek } from "@shared/clinical";
import { formatDate, formatTime, limaToUtc, utcToLimaParts } from "@shared/datetime";
import { SLOT_MINUTES } from "@shared/slots";
import { cn } from "../lib/cn";
import { EmptyState } from "./EmptyState";

const DAY_NAMES = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

const minuteOf = (slot: AgendaSlot) => utcToLimaParts(slot.startsAt).minute;
const clock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/** De la primera a la última hora con horarios en la semana (FR-012a). */
function rowsOf(week: AgendaWeek): number[] {
	const used = week.days.flatMap((day) => day.slots.map(minuteOf));
	if (used.length === 0) return [];
	const rows = new Set(used);
	for (let minute = Math.min(...used); minute < Math.max(...used); minute += SLOT_MINUTES) rows.add(minute);
	return [...rows].sort((a, b) => a - b);
}

function Cell({ slot, onSelect }: { slot: AgendaSlot | undefined; onSelect: (appointmentId: string) => void }) {
	if (!slot) return <span className="text-xs text-texto-secundario">Sin atención</span>;
	return (
		<div className="space-y-1">
			{slot.state === "closed" && (
				<p className="rounded bg-superficie-sutil p-1 text-xs text-texto-secundario">
					Cerrado: {slot.closureReason ?? "sin motivo"}
				</p>
			)}
			{slot.state === "free" && <p className="text-xs font-semibold text-exito-texto">Libre</p>}
			{slot.appointments.map((appointment) => (
				<button
					key={appointment.id}
					type="button"
					onClick={() => onSelect(appointment.id)}
					className="w-full rounded-md bg-superficie-sutil p-1.5 text-left break-words ring-1 ring-texto/20 hover:ring-2 hover:ring-guinda-700"
				>
					<span className="block text-xs text-texto-secundario">{formatTime(appointment.startsAt)}</span>
					<span className="block font-semibold text-texto">{appointment.student.fullName}</span>
					<span className="block text-xs text-texto-secundario">
						{APPOINTMENT_STATUS_LABELS[appointment.status]}
						{appointment.status === "scheduled" && appointment.arrivedAt !== null && " · En espera"}
						{appointment.overdue && " · Atrasada"}
					</span>
				</button>
			))}
		</div>
	);
}

export function AgendaCalendar({
	week,
	selectedDate,
	onSelect,
}: {
	week: AgendaWeek;
	/** Día que se ve en celular. */
	selectedDate: string;
	onSelect: (appointmentId: string) => void;
}) {
	const rows = rowsOf(week);
	if (rows.length === 0) return <EmptyState title="Sin horarios esta semana" description="Elige otra semana." />;
	const emptyDay = week.days.some((day) => day.date === selectedDate && day.slots.length === 0);
	const column = (date: string) => cn("border-l border-texto/10 p-1.5 align-top", date !== selectedDate && "max-md:hidden");

	return (
		<>
			{emptyDay && <p className="p-3 text-sm text-texto-secundario md:hidden">Sin horarios este día</p>}
			<table className={cn("w-full table-fixed border-collapse text-sm", emptyDay && "max-md:hidden")}>
				<caption className="sr-only">Citas de la semana por día y hora</caption>
				<thead>
					<tr>
						<th scope="col" className="w-14 p-1.5 text-left text-xs text-texto-secundario">
							Hora
						</th>
						{week.days.map((day, index) => (
							<th
								key={day.date}
								scope="col"
								aria-current={day.date === selectedDate ? "date" : undefined}
								className={cn(column(day.date), "text-left font-serif font-bold text-texto", day.date === selectedDate && "bg-chip-rosa")}
							>
								{`${DAY_NAMES[index]} ${formatDate(limaToUtc(day.date, 720)).slice(0, 5)}`}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map((minute) => (
						<tr key={minute} className="border-t border-texto/10">
							<th scope="row" className="p-1.5 text-left align-top text-xs font-semibold text-texto-secundario">
								{clock(minute)}
							</th>
							{week.days.map((day) => (
								<td key={day.date} className={column(day.date)}>
									<Cell slot={day.slots.find((slot) => minuteOf(slot) === minute)} onSelect={onSelect} />
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</>
	);
}
