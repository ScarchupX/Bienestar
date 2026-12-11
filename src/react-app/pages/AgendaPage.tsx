/** Agenda de Citas del médico (CU-09; FR-001 a FR-006). */
import { APPOINTMENT_STATUS_LABELS, type AppointmentStatus } from "@shared/appointments";
import { isSameLimaDay, limaDateOf, type DoctorAppointment } from "@shared/clinical";
import {
	addLimaDays,
	formatDateTime,
	formatLongDate,
	formatTime,
	limaToUtc,
	limaWeekStart,
	utcToLimaParts,
} from "@shared/datetime";
import { ChevronLeft, ChevronRight, Stethoscope } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { useAgendaWeek, useAttendance, useWaiting, type AttendancePath } from "../api/agenda";
import { AgendaCalendar } from "../components/AgendaCalendar";
import { Button } from "../components/Button";
import { Dialog } from "../components/Dialog";
import { StatusChip } from "../components/StatusChip";
import { TextField } from "../components/TextField";
import { useToast } from "../components/Toast";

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

function AppointmentDetail({ appointment, ...props }: ActionProps) {
	const arrived = appointment.arrivedAt !== null && appointment.status === "scheduled";
	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-center gap-2">
				<StatusChip label={APPOINTMENT_STATUS_LABELS[appointment.status]} tone={TONES[appointment.status]} />
				{arrived && <StatusChip label="En espera" tone="success" dot />}
				<Flags appointment={appointment} />
			</div>
			<p className="text-sm text-texto-secundario">
				{appointment.code} · Código {appointment.student.studentCode}
				{appointment.reason && ` · ${appointment.reason}`}
			</p>
			<Actions appointment={appointment} {...props} />
		</div>
	);
}

const isSunday = (date: string) => utcToLimaParts(limaToUtc(date, 720)).weekday === 7;
/** El calendario va de lunes a sábado: un domingo se muestra como el lunes siguiente (FR-012). */
const skipSunday = (date: string) => (isSunday(date) ? addLimaDays(date, 1) : date);

export function AgendaPage() {
	const [today] = useState(() => skipSunday(limaDateOf(Date.now())));
	const [date, setDate] = useState(today);
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [confirming, setConfirming] = useState<DoctorAppointment | null>(null);
	const week = useAgendaWeek(limaWeekStart(limaToUtc(date, 720)));
	const waiting = useWaiting();
	const attendance = useAttendance();
	const toast = useToast();
	const failed = [week, waiting].find((query) => query.isError);
	// Se busca en los datos para que el detalle se actualice con cada recarga.
	const selected = week.data?.days
		.flatMap((day) => day.slots.flatMap((slot) => slot.appointments))
		.find((appointment) => appointment.id === selectedId);

	function send(appointment: DoctorAppointment, path: AttendancePath) {
		attendance.mutate(
			{ id: appointment.id, path },
			{
				onSuccess: () => {
					toast.show(DONE[path]);
					setSelectedId(null);
				},
				onError: (error) => toast.show(error.message, "error"),
				onSettled: () => setConfirming(null),
			},
		);
	}

	const actionProps = {
		busy: attendance.isPending,
		onAct: (appointment: DoctorAppointment, path: AttendancePath) => {
			if (path !== "no-show") return send(appointment, path);
			setSelectedId(null);
			setConfirming(appointment);
		},
	};

	function moveDay(step: 1 | -1) {
		const target = addLimaDays(date, step);
		setDate(isSunday(target) ? addLimaDays(target, step) : target);
	}

	const arrow = "rounded-lg bg-superficie-sutil p-3 text-texto ring-1 ring-texto/15 hover:bg-fondo";
	/** Flechas por semana desde 768 px y por día en celular. */
	const arrows = (step: 1 | -1) => {
		const Icon = step === 1 ? ChevronRight : ChevronLeft;
		return (
			<>
				<button
					type="button"
					className={`${arrow} max-md:hidden`}
					aria-label={step === 1 ? "Semana siguiente" : "Semana anterior"}
					onClick={() => setDate(addLimaDays(date, step * 7))}
				>
					<Icon className="size-4" aria-hidden="true" />
				</button>
				<button
					type="button"
					className={`${arrow} md:hidden`}
					aria-label={step === 1 ? "Día siguiente" : "Día anterior"}
					onClick={() => moveDay(step)}
				>
					<Icon className="size-4" aria-hidden="true" />
				</button>
			</>
		);
	};

	return (
		<div className="mx-auto max-w-7xl space-y-5">
			<header>
				<h1 className="font-serif text-3xl font-bold text-texto">Agenda de Citas</h1>
				<p className="mt-1 text-sm text-texto-secundario first-letter:uppercase">{formatLongDate(limaToUtc(date, 720))}</p>
			</header>

			{failed?.error && (
				<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm text-guinda-800">
					{failed.error.message}
				</p>
			)}

			<div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_17rem]">
				<div className="min-w-0 space-y-4">
					<div className={`${card} flex flex-wrap items-end gap-3`}>
						{arrows(-1)}
						<TextField
							label="Fecha"
							type="date"
							value={date}
							onChange={(event) => event.target.value && setDate(skipSunday(event.target.value))}
						/>
						{arrows(1)}
						<Button variant="secondary" onClick={() => setDate(today)}>
							Hoy
						</Button>
					</div>

					<div className={card}>
						{week.isPending && (
							<p role="status" className="text-sm text-texto-secundario">
								Cargando la agenda…
							</p>
						)}
						{week.data && <AgendaCalendar week={week.data} selectedDate={date} onSelect={setSelectedId} />}
					</div>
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

			{selected && (
				<Dialog
					open
					title={selected.student.fullName}
					description={formatDateTime(selected.startsAt)}
					onClose={() => setSelectedId(null)}
				>
					<AppointmentDetail appointment={selected} {...actionProps} />
				</Dialog>
			)}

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
