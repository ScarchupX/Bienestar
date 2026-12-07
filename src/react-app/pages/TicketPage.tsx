/** Ticket imprimible de la cita (FR-021; research R10). */
import { formatLongDate, formatTime } from "@shared/datetime";
import { Download, Printer } from "lucide-react";
import { Link, useParams } from "react-router";
import { useAppointment } from "../api/appointments";
import { useProfile } from "../api/profile";
import { Button } from "../components/Button";

export function TicketPage() {
	const { id = "" } = useParams();
	const appointment = useAppointment(id);
	const profile = useProfile();

	if (appointment.isError) {
		return (
			<p role="alert" className="mx-auto max-w-xl rounded-lg bg-chip-alerta px-4 py-3 text-guinda-800">
				{appointment.error.message}
			</p>
		);
	}
	if (!appointment.data || !profile.data) {
		return (
			<p role="status" className="text-center text-texto-secundario">
				Cargando ticket…
			</p>
		);
	}

	const cita = appointment.data;
	const rows = [
		["Estudiante", `${profile.data.firstNames} ${profile.data.lastNames}`],
		["Código de estudiante", profile.data.studentCode ?? "—"],
		["Especialidad", cita.specialty.name],
		["Médico", `Dr(a). ${cita.doctor.fullName}`],
		["Fecha", formatLongDate(cita.startsAt)],
		["Hora", `${formatTime(cita.startsAt)} - ${formatTime(cita.endsAt)}`],
		["Consultorio", cita.room],
	];

	return (
		<div className="mx-auto max-w-xl space-y-4">
			<article id="ticket" aria-labelledby="ticket-titulo" className="rounded-card bg-superficie p-6 shadow-card">
				<p className="text-xs font-semibold tracking-wider text-guinda-700 uppercase">UNSCH • Dirección de Bienestar Universitario</p>
				<h1 id="ticket-titulo" className="mt-1 font-serif text-2xl font-bold text-texto">
					Ticket de Cita Médica
				</h1>
				<p className="mt-2 font-serif text-3xl font-bold text-guinda-700">{cita.code}</p>
				{!cita.actions.canPrintTicket && (
					<p className="mt-2 rounded-lg bg-advertencia-fondo px-3 py-2 text-sm text-advertencia-texto">Esta cita ya no está programada.</p>
				)}
				<dl className="mt-4 divide-y divide-texto/10 text-sm">
					{rows.map(([term, value]) => (
						<div key={term} className="flex justify-between gap-3 py-2">
							<dt className="text-texto-secundario">{term}</dt>
							<dd className="text-right font-semibold text-texto">{value}</dd>
						</div>
					))}
				</dl>
				<ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-texto-secundario">
					<li>La tolerancia de llegada es de 10 minutos.</li>
					<li>Preséntate con tu carné universitario y tu DNI.</li>
					<li>La atención es gratuita.</li>
				</ul>
			</article>
			<div className="flex flex-wrap items-center gap-2 print:hidden">
				<Button icon={<Printer className="size-4" aria-hidden="true" />} onClick={() => window.print()}>
					Imprimir
				</Button>
				<Button variant="secondary" icon={<Download className="size-4" aria-hidden="true" />} onClick={() => window.print()}>
					Descargar ticket
				</Button>
				<Link to="/citas" className="ml-auto font-semibold text-guinda-700 underline">
					Ir a Mis Citas
				</Link>
			</div>
			<p className="text-xs text-texto-secundario print:hidden">Para descargarlo, elige "Guardar como PDF" en el diálogo de impresión.</p>
		</div>
	);
}
