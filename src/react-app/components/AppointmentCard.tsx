/** Tarjeta de una cita en "Mis Citas" (FR-033). */
import { withoutFinalDot, type Appointment } from "@shared/appointments";
import { formatDate, formatTime } from "@shared/datetime";
import { CalendarDays, Clock, Eye, FileText } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Link } from "react-router";
import { cn } from "../lib/cn";
import { AppointmentStatusChips } from "./AppointmentStatusChips";

function Datum({ icon, term, value }: { icon: ReactNode; term: string; value: string }) {
	return (
		<div>
			<dt className="flex items-center gap-2 text-xs text-texto-secundario">
				{icon}
				{term}
			</dt>
			<dd className="pl-6 text-sm font-semibold text-texto">{value}</dd>
		</div>
	);
}

export function AppointmentCard({ appointment, actions }: { appointment: Appointment; actions?: ReactNode }) {
	const titleId = useId();
	const { cancellation, dbuReason, status } = appointment;
	return (
		<article
			aria-labelledby={titleId}
			className={cn(
				"rounded-card p-5 shadow-card",
				status === "cancelled" ? "bg-superficie-sutil ring-1 ring-texto/10" : "bg-superficie",
				status === "reschedule_required" && "ring-2 ring-advertencia-texto",
			)}
		>
			<div className="flex items-start gap-4">
				<span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-lg bg-chip-rosa font-bold text-guinda-700">
					{appointment.doctor.initials}
				</span>
				<div className="min-w-0 flex-1">
					<div className="flex flex-wrap items-center gap-2">
						<span id={titleId} className="rounded-md bg-superficie-sutil px-2 py-0.5 font-mono text-xs font-semibold">
							{appointment.code}
						</span>
						<span className="text-xs font-semibold tracking-wider text-texto-secundario uppercase">{appointment.specialty.name}</span>
						<AppointmentStatusChips appointment={appointment} />
					</div>
					<h3 className="mt-1 font-sans text-lg font-semibold text-texto">Dr(a). {appointment.doctor.fullName}</h3>
					<p className="text-sm text-texto-secundario">{appointment.room}</p>
				</div>
			</div>

			{status === "reschedule_required" && (
				<p className="mt-3 rounded-lg bg-advertencia-fondo px-3 py-2 text-sm text-advertencia-texto">
					La DBU no podrá atenderte en este horario: {withoutFinalDot(dbuReason)}. Elige uno nuevo o cancela la cita.
				</p>
			)}

			<dl className={cn("mt-3 grid gap-3 rounded-lg p-3 sm:grid-cols-3", status === "cancelled" ? "bg-superficie" : "bg-superficie-sutil")}>
				<Datum icon={<CalendarDays className="size-4" aria-hidden="true" />} term="Fecha" value={formatDate(appointment.startsAt)} />
				<Datum icon={<Clock className="size-4" aria-hidden="true" />} term="Hora" value={formatTime(appointment.startsAt)} />
				<Datum icon={<FileText className="size-4" aria-hidden="true" />} term="Motivo de consulta" value={appointment.reason ?? "Sin motivo"} />
			</dl>

			{cancellation && (
				<p className="mt-3 text-sm text-texto-secundario">
					Cancelada el {formatDate(cancellation.at)}. Motivo: {cancellation.reason}
				</p>
			)}

			<div className="mt-3 flex flex-wrap justify-end gap-2">
				{actions}
				<Link
					to={`/citas/${appointment.id}`}
					className="inline-flex items-center gap-2 rounded-lg bg-superficie-sutil px-4 py-2 text-sm font-semibold text-texto ring-1 ring-texto/15 hover:bg-fondo"
				>
					<Eye className="size-4" aria-hidden="true" />
					Ver detalle
				</Link>
			</div>
		</article>
	);
}
