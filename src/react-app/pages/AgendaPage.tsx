/** Agenda de Citas del médico (CU-09; FR-001 a FR-006). */
import { APPOINTMENT_STATUS_LABELS, type AppointmentStatus } from "@shared/appointments";
import { isSameLimaDay, limaDateOf, type AgendaSlot, type DoctorAppointment } from "@shared/clinical";
import { addLimaDays, formatDate, formatDateTime, formatLongDate, formatTime, limaToUtc } from "@shared/datetime";
import { ChevronLeft, ChevronRight, Stethoscope } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { useAgendaDay, useAgendaWeek, useAttendance, useWaiting, type AttendancePath } from "../api/agenda";
import { Button } from "../components/Button";
import { Dialog } from "../components/Dialog";
import { EmptyState } from "../components/EmptyState";
import { StatusChip } from "../components/StatusChip";
import { Tabs } from "../components/Tabs";
import { TextField } from "../components/TextField";
import { useToast } from "../components/Toast";

type View = "day" | "week";

const DONE: Record<AttendancePath, string> = {
	arrival: "Llegada registrada.",
	"arrival/undo": "Llegada deshecha.",
	"no-show": "Inasistencia registrada.",
	"no-show/undo": "Inasistencia deshecha.",
};

const TONES: Record<AppointmentStatus, "brand" | "success" | "neutral" | "danger" | "warning"> = {
	scheduled: "brand",
	attended: "success",
	cancelled: "neutral",
	no_show: "danger",
	reschedule_required: "warning",
};

const card = "rounded-card bg-superficie p-4 shadow-card";
const small = "px-3 py-1.5 text-sm";

function elapsed(since: number): string {
	const minutes = Math.max(0, Math.floor((Date.now() - since) / 60_000));
	if (minutes < 60) return `hace ${minutes} min`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `hace ${hours} h`;
	const days = Math.floor(hours / 24);
	return days === 1 ? "hace 1 día" : `hace ${days} días`;
}

function noShowFrom(allowedAt: number): string {
	return isSameLimaDay(allowedAt, Date.now()) ? `las ${formatTime(allowedAt)}` : `el ${formatDateTime(allowedAt)}`;
}

interface ActionProps {
	appointment: DoctorAppointment;
	busy: boolean;
	onAct: (appointment: DoctorAppointment, path: AttendancePath) => void;
}

function Actions({ appointment, busy, onAct }: ActionProps) {
	const { actions } = appointment;
	const button = (path: AttendancePath, label: string, variant: "primary" | "secondary" = "secondary") => (
		<Button variant={variant} className={small} disabled={busy} onClick={() => onAct(appointment, path)}>
			{label}
		</Button>
	);
	return (
		<div className="flex flex-wrap items-center gap-2">
			{actions.canAttend && (
				<Link
					to={`/agenda/atencion/${appointment.id}`}
					className="inline-flex items-center gap-2 rounded-lg bg-guinda-700 px-3 py-1.5 text-sm font-semibold text-blanco hover:bg-guinda-900"
				>
					<Stethoscope className="size-4" aria-hidden="true" />
					Atender
				</Link>
			)}
			{actions.canMarkArrival && button("arrival", "Marcar llegada", "primary")}
			{actions.canUndoArrival && button("arrival/undo", "Deshacer llegada")}
			{actions.canMarkNoShow && button("no-show", "Marcar inasistencia")}
			{actions.canUndoNoShow && button("no-show/undo", "Deshacer inasistencia")}
			{!actions.canMarkNoShow && actions.noShowAllowedAt !== null && (
				<p className="text-xs text-texto-secundario">Inasistencia disponible desde {noShowFrom(actions.noShowAllowedAt)}</p>
			)}
		</div>
	);
}

function Flags({ appointment }: { appointment: DoctorAppointment }) {
	return (
		<>
			{appointment.overdue && <StatusChip label="Atrasada" tone="danger" />}
			{appointment.lateRecord && <StatusChip label="Registro tardío" tone="warning" />}
		</>
	);
}

function AppointmentRow({ appointment, ...props }: ActionProps) {
	const arrived = appointment.arrivedAt !== null && appointment.status === "scheduled";
	return (
		<article aria-label={`${appointment.student.fullName}, ${appointment.code}`} className="space-y-2">
			<div className="flex flex-wrap items-center gap-2">
				<h3 className="font-semibold text-texto">{appointment.student.fullName}</h3>
				<StatusChip label={APPOINTMENT_STATUS_LABELS[appointment.status]} tone={TONES[appointment.status]} />
				{arrived && <StatusChip label="En espera" tone="success" dot />}
				<Flags appointment={appointment} />
			</div>
			<p className="text-sm text-texto-secundario">
				{appointment.code} · Código {appointment.student.studentCode}
				{appointment.reason && ` · ${appointment.reason}`}
			</p>
			<Actions appointment={appointment} {...props} />
		</article>
	);
}

function Slot({ slot, ...props }: { slot: AgendaSlot } & Omit<ActionProps, "appointment">) {
	return (
		<li className={`${card} grid gap-3 sm:grid-cols-[7rem_1fr]`}>
			<p className="font-serif font-bold text-texto">
				{formatTime(slot.startsAt)} – {formatTime(slot.endsAt)}
			</p>
			<div className="space-y-3">
				{slot.state === "closed" && <p className="text-sm text-texto-secundario">Cerrado: {slot.closureReason ?? "sin motivo"}</p>}
				{slot.state === "free" && slot.appointments.length === 0 && <p className="text-sm text-texto-secundario">Libre</p>}
				{slot.appointments.map((appointment) => (
					<AppointmentRow key={appointment.id} appointment={appointment} {...props} />
				))}
			</div>
		</li>
	);
}

export function AgendaPage() {
	const [today] = useState(() => limaDateOf(Date.now()));
	const [view, setView] = useState<View>("day");
	const [date, setDate] = useState(today);
	const [confirming, setConfirming] = useState<DoctorAppointment | null>(null);
	const day = useAgendaDay(date);
	const week = useAgendaWeek(date, view === "week");
	const waiting = useWaiting();
	const attendance = useAttendance();
	const toast = useToast();
	const step = view === "day" ? 1 : 7;
	const failed = [day, week, waiting].find((query) => query.isError);

	function send(appointment: DoctorAppointment, path: AttendancePath) {
		attendance.mutate(
			{ id: appointment.id, path },
			{
				onSuccess: () => toast.show(DONE[path]),
				onError: (error) => toast.show(error.message, "error"),
				onSettled: () => setConfirming(null),
			},
		);
	}

	const actionProps = {
		busy: attendance.isPending,
		onAct: (appointment: DoctorAppointment, path: AttendancePath) =>
			path === "no-show" ? setConfirming(appointment) : send(appointment, path),
	};

	const arrow = "rounded-lg bg-superficie-sutil p-3 text-texto ring-1 ring-texto/15 hover:bg-fondo";

	return (
		<div className="mx-auto max-w-6xl space-y-5">
			<header>
				<h1 className="font-serif text-3xl font-bold text-texto">Agenda de Citas</h1>
				<p className="mt-1 text-sm text-texto-secundario first-letter:uppercase">{formatLongDate(limaToUtc(date, 720))}</p>
			</header>

			{failed?.error && (
				<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm text-guinda-800">
					{failed.error.message}
				</p>
			)}

			<div className="grid items-start gap-5 lg:grid-cols-[1fr_20rem]">
				<div className="space-y-4">
					<div className={`${card} flex flex-wrap items-end gap-3`}>
						<button type="button" className={arrow} aria-label={view === "day" ? "Día anterior" : "Semana anterior"} onClick={() => setDate(addLimaDays(date, -step))}>
							<ChevronLeft className="size-4" aria-hidden="true" />
						</button>
						<TextField label="Fecha" type="date" value={date} onChange={(event) => event.target.value && setDate(event.target.value)} />
						<button type="button" className={arrow} aria-label={view === "day" ? "Día siguiente" : "Semana siguiente"} onClick={() => setDate(addLimaDays(date, step))}>
							<ChevronRight className="size-4" aria-hidden="true" />
						</button>
						<Button variant="secondary" onClick={() => setDate(today)}>
							Hoy
						</Button>
					</div>

					<Tabs
						label="Vista de la agenda"
						tone="brand"
						value={view}
						onChange={setView}
						items={[
							{ key: "day", label: "Día" },
							{ key: "week", label: "Semana" },
						]}
					>
						{view === "day" ? (
							<>
								{day.isPending && (
									<p role="status" className="text-sm text-texto-secundario">
										Cargando la agenda…
									</p>
								)}
								{day.data?.slots.length === 0 && (
									<div className={card}>
										<EmptyState title="Sin horarios este día" description="Elige otra fecha o revisa la vista semanal." />
									</div>
								)}
								<ul className="space-y-3">
									{day.data?.slots.map((slot) => <Slot key={slot.startsAt} slot={slot} {...actionProps} />)}
								</ul>
							</>
						) : (
							<ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
								{week.data?.days.map((item) => (
									<li key={item.date}>
										<button
											type="button"
											className={`${card} w-full text-left hover:bg-superficie-sutil`}
											onClick={() => {
												setDate(item.date);
												setView("day");
											}}
										>
											<span className="block font-serif font-bold text-texto">{formatDate(limaToUtc(item.date, 720))}</span>
											<span className="block text-sm text-texto-secundario">
												{item.appointments === 1 ? "1 cita" : `${item.appointments} citas`}
											</span>
										</button>
									</li>
								))}
							</ul>
						)}
					</Tabs>
				</div>

				<section aria-labelledby="pacientes-en-espera" className={card}>
					<h2 id="pacientes-en-espera" className="font-serif text-lg font-bold text-texto">
						Pacientes en espera
					</h2>
					{waiting.data?.items.length === 0 && <p className="mt-2 text-sm text-texto-secundario">No hay pacientes en espera.</p>}
					<ul className="mt-3 divide-y divide-texto/10">
						{waiting.data?.items.map((appointment) => (
							<li key={appointment.id} className="space-y-2 py-3">
								<p className="font-semibold text-texto">{appointment.student.fullName}</p>
								<p className="text-sm text-texto-secundario">
									Cita {formatDateTime(appointment.startsAt)} · llegó {elapsed(appointment.arrivedAt!)}
								</p>
								<div className="flex flex-wrap gap-2">
									<Flags appointment={appointment} />
								</div>
								<Actions appointment={appointment} {...actionProps} />
							</li>
						))}
					</ul>
				</section>
			</div>

			{confirming && (
				<Dialog
					open
					title="Marcar inasistencia"
					description={`${confirming.student.fullName} · ${formatDateTime(confirming.startsAt)}`}
					onClose={() => setConfirming(null)}
					footer={
						<>
							<Button variant="secondary" onClick={() => setConfirming(null)}>
								Volver
							</Button>
							<Button variant="danger" loading={attendance.isPending} onClick={() => send(confirming, "no-show")}>
								Confirmar inasistencia
							</Button>
						</>
					}
				>
					<p className="text-sm text-texto">
						La inasistencia cuenta para la sanción del estudiante. Solo podrás deshacerla hoy mismo.
					</p>
				</Dialog>
			)}
		</div>
	);
}
