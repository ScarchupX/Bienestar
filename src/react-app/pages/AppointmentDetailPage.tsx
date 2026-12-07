/** Detalle de una cita con sus cambios y acceso al ticket (CU-08). */
import { withoutFinalDot, type HistoryType } from "@shared/appointments";
import { formatDateTime, formatLongDate, formatTime } from "@shared/datetime";
import { ArrowLeft, Printer } from "lucide-react";
import { Link, useParams } from "react-router";
import { useAppointment } from "../api/appointments";
import { AppointmentStatusChips } from "../components/AppointmentStatusChips";
import { AppointmentActionButtons } from "./appointments/AppointmentActionButtons";

const HISTORY_LABELS: Record<HistoryType, string> = {
	booked: "Reservada",
	rescheduled: "Reprogramada",
	cancelled: "Cancelada",
	reschedule_required: "Reprogramación requerida por la DBU",
};

export function AppointmentDetailPage() {
	const { id = "" } = useParams();
	const appointment = useAppointment(id);
	const cita = appointment.data;

	return (
		<div className="mx-auto max-w-3xl space-y-4">
			<Link to="/citas" className="inline-flex items-center gap-2 font-semibold text-guinda-700 underline">
				<ArrowLeft className="size-4" aria-hidden="true" />
				Volver a Mis Citas
			</Link>
			{appointment.isError && (
				<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm text-guinda-800">
					{appointment.error.message}
				</p>
			)}
			{appointment.isPending && (
				<p role="status" className="text-sm text-texto-secundario">
					Cargando la cita…
				</p>
			)}
			{cita && (
				<>
					<section aria-labelledby="detalle-titulo" className="rounded-card bg-superficie p-6 shadow-card">
						<div className="flex flex-wrap items-center gap-2">
							<h1 id="detalle-titulo" className="mr-auto font-serif text-2xl font-bold text-texto">
								Cita {cita.code}
							</h1>
							<AppointmentStatusChips appointment={cita} />
						</div>
						{cita.status === "reschedule_required" && (
							<p className="mt-3 rounded-lg bg-advertencia-fondo px-3 py-2 text-sm text-advertencia-texto">
								La DBU no podrá atenderte en este horario: {withoutFinalDot(cita.dbuReason)}. Elige uno nuevo o cancela la cita.
							</p>
						)}
						<dl className="mt-4 divide-y divide-texto/10 text-sm">
							{[
								["Especialidad", cita.specialty.name],
								["Médico", `Dr(a). ${cita.doctor.fullName} (CMP ${cita.doctor.licenseNumber})`],
								["Consultorio", cita.room],
								["Fecha", formatLongDate(cita.startsAt)],
								["Hora", `${formatTime(cita.startsAt)} - ${formatTime(cita.endsAt)}`],
								["Motivo de consulta", cita.reason ?? "Sin motivo"],
								...(cita.cancellation
									? [
											["Cancelada el", `${formatDateTime(cita.cancellation.at)}${cita.cancellation.late ? " (tardía)" : ""}`],
											["Motivo de cancelación", cita.cancellation.reason],
										]
									: []),
							].map(([term, value]) => (
								<div key={term} className="flex justify-between gap-3 py-2">
									<dt className="text-texto-secundario">{term}</dt>
									<dd className="text-right font-semibold text-texto">{value}</dd>
								</div>
							))}
						</dl>
						<div className="mt-4 flex flex-wrap justify-end gap-2">
							<AppointmentActionButtons appointment={cita} />
							{cita.actions.canPrintTicket && (
								<Link
									to={`/horarios/ticket/${cita.id}`}
									className="inline-flex items-center gap-2 rounded-lg bg-superficie-sutil px-4 py-2.5 font-semibold text-texto ring-1 ring-texto/15"
								>
									<Printer className="size-4" aria-hidden="true" />
									Imprimir ticket
								</Link>
							)}
						</div>
					</section>
					<section aria-labelledby="cambios-titulo" className="rounded-card bg-superficie p-6 shadow-card">
						<h2 id="cambios-titulo" className="font-serif text-lg font-bold text-texto">
							Historial de cambios
						</h2>
						<ol className="mt-3 space-y-3">
							{cita.history?.map((entry) => (
								<li key={`${entry.type}-${entry.occurredAt}`} className="text-sm">
									<p className="font-semibold text-texto">
										{HISTORY_LABELS[entry.type]}
										{entry.late && " (tardía)"} · {formatDateTime(entry.occurredAt)}
									</p>
									<p className="text-texto-secundario">
										{entry.fromStartsAt && `Antes: ${formatDateTime(entry.fromStartsAt)}. `}
										{entry.toStartsAt && `Horario: ${formatDateTime(entry.toStartsAt)}.`}
									</p>
								</li>
							))}
						</ol>
					</section>
				</>
			)}
		</div>
	);
}
