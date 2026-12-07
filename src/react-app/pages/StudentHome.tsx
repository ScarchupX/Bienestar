/** Inicio del estudiante (FR-035; prototipo 03-dashboard-estudiante). */
import { CANCELLATION_LIMIT, REGULATION, type Appointment } from "@shared/appointments";
import { formatLongDate, formatTime } from "@shared/datetime";
import { penaltyMessage } from "@shared/errors";
import { initialsOf } from "@shared/roles";
import {
	Apple,
	Brain,
	CalendarCheck,
	CalendarClock,
	CalendarPlus,
	CalendarX,
	ClipboardList,
	Clock,
	FileHeart,
	History,
	Pill,
	ShieldCheck,
	Siren,
	Smile,
	Stethoscope,
	TriangleAlert,
	type LucideIcon,
} from "lucide-react";
import { useId, type ReactNode } from "react";
import { Link } from "react-router";
import { useDashboard } from "../api/appointments";
import { useSpecialties } from "../api/availability";
import { useProfile } from "../api/profile";
import { EmptyState } from "../components/EmptyState";
import { KpiCard } from "../components/KpiCard";
import { StatusChip } from "../components/StatusChip";
import { cn } from "../lib/cn";

const ACTIONS: { title: string; text: string; icon: LucideIcon; to?: string; primary?: boolean }[] = [
	{ title: "Agendar Nueva Cita", text: "Elige especialidad, médico y turno.", icon: CalendarPlus, to: "/horarios", primary: true },
	{ title: "Consultar Horarios", text: "Turnos disponibles por especialidad.", icon: Clock, to: "/horarios" },
	{ title: "Historial de Citas", text: "Tus citas, cambios y cancelaciones.", icon: History, to: "/citas" },
	{ title: "Historial Clínico", text: "Diagnósticos y antecedentes de salud.", icon: FileHeart },
	{ title: "Recetas Vigentes", text: "Medicamentos indicados.", icon: Pill },
];

const SPECIALTY_ICONS: Record<string, LucideIcon> = {
	"esp-odontologia": Smile,
	"esp-psicologia": Brain,
	"esp-nutricion": Apple,
	"esp-topico": Siren,
};

function SpecialtyIcon({ id }: { id: string }) {
	const Icon = SPECIALTY_ICONS[id] ?? Stethoscope;
	return (
		<span className="grid size-10 shrink-0 place-items-center rounded-lg bg-superficie-sutil text-guinda-700">
			<Icon className="size-5" aria-hidden="true" />
		</span>
	);
}

function Section({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
	const titleId = useId();
	return (
		<section aria-labelledby={titleId} className={cn("rounded-card bg-superficie p-5 shadow-card", className)}>
			<h2 id={titleId} className="mb-3 font-serif text-xl font-bold text-texto">
				{title}
			</h2>
			{children}
		</section>
	);
}

function CurrentAppointment({ appointment }: { appointment: Appointment }) {
	const data = [
		["Fecha y hora", formatLongDate(appointment.startsAt), formatTime(appointment.startsAt)],
		["Médico asignado", `Dr(a). ${appointment.doctor.fullName}`, `CMP ${appointment.doctor.licenseNumber}`],
		["Ubicación", appointment.room, "Atención presencial"],
	];
	return (
		<>
			<p className="text-sm text-texto-secundario">Ticket {appointment.code}</p>
			<p className="mt-1 font-serif text-2xl font-bold text-texto">{appointment.specialty.name}</p>
			<dl className="mt-3 grid gap-3 rounded-lg bg-superficie-sutil p-3 md:grid-cols-3">
				{data.map(([term, value, detail]) => (
					<div key={term}>
						<dt className="text-xs font-semibold text-texto-secundario uppercase">{term}</dt>
						<dd className="font-semibold text-texto">{value}</dd>
						<dd className="text-sm text-texto-secundario">{detail}</dd>
					</div>
				))}
			</dl>
			<p className="mt-3 rounded-lg bg-superficie-sutil px-3 py-2 text-sm text-texto">
				La tolerancia de llegada es de 10 minutos. Preséntate con tu carné universitario y tu DNI.
			</p>
			<div className="mt-3 flex flex-wrap gap-4">
				<Link to={`/citas/${appointment.id}`} className="font-semibold text-guinda-700 underline">
					Ver detalle
				</Link>
				<Link to={`/horarios/ticket/${appointment.id}`} className="font-semibold text-guinda-700 underline">
					Ver ticket
				</Link>
			</div>
		</>
	);
}

export function StudentHome({ firstName }: { firstName: string }) {
	const profile = useProfile();
	const dashboard = useDashboard();
	const specialties = useSpecialties();
	const data = dashboard.data;

	return (
		<div className="mx-auto max-w-6xl space-y-5">
			<header className="flex flex-wrap items-center justify-between gap-4 rounded-card bg-superficie p-5 shadow-card sm:p-6">
				<div className="min-w-0">
					<div className="flex flex-wrap gap-2">
						{data && <StatusChip label={`Semestre académico ${data.cycle}`} tone="neutral" />}
						{profile.data?.studentCode && <StatusChip label={`Código: ${profile.data.studentCode}`} tone="brand" />}
					</div>
					<h1 className="mt-2 font-serif text-3xl font-bold text-texto">¡Bienvenido(a), {firstName}!</h1>
					{profile.data?.school && <p className="text-texto-secundario">Escuela Profesional de {profile.data.school}</p>}
				</div>
				{profile.data && (
					<span aria-hidden="true" className="grid size-16 place-items-center rounded-full bg-chip-rosa text-xl font-bold text-guinda-700">
						{initialsOf(profile.data.firstNames, profile.data.lastNames)}
					</span>
				)}
			</header>

			{dashboard.isError && (
				<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm text-guinda-800">
					{dashboard.error.message}
				</p>
			)}
			{data?.penalty && (
				<p className="flex gap-2 rounded-lg bg-chip-alerta px-4 py-3 font-semibold text-guinda-800">
					<TriangleAlert className="size-5 shrink-0" aria-hidden="true" />
					{penaltyMessage(data.penalty.endsAt, data.penalty.reason)}
				</p>
			)}
			{data && data.needsReschedule.length > 0 && (
				<div className="rounded-lg bg-advertencia-fondo px-4 py-3 text-advertencia-texto">
					<p className="font-semibold">Tienes citas que la DBU no podrá atender. Elige un nuevo horario o cancélalas:</p>
					<ul className="mt-1 list-disc pl-5 text-sm">
						{data.needsReschedule.map((item) => (
							<li key={item.id}>
								<Link to={`/citas/${item.id}`} className="font-semibold underline">
									Reprogramar {item.code} ({item.specialty.name})
								</Link>
							</li>
						))}
					</ul>
				</div>
			)}

			{data && (
				<div role="group" aria-label={`Indicadores del ciclo ${data.cycle}`} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
					<KpiCard
						label="Citas programadas"
						value={data.kpis.scheduled}
						hint={data.nextAppointment ? `Próxima: ${data.nextAppointment.specialty.name}` : undefined}
						icon={CalendarClock}
					/>
					<KpiCard label="Citas atendidas" value={data.kpis.attended} icon={CalendarCheck} />
					<KpiCard
						label="Cancelaciones"
						value={data.kpis.cancellations}
						hint={`Límite: ${CANCELLATION_LIMIT} por ciclo`}
						icon={CalendarX}
					/>
					<KpiCard
						label="Penalidades"
						value={data.kpis.activePenalties}
						hint={data.kpis.activePenalties ? "Suspensión activa" : "Sin sanciones"}
						icon={ShieldCheck}
					/>
				</div>
			)}

			{data && (
				<Section title="Cita programada vigente" className="border-t-4 border-guinda-700">
					{data.nextAppointment ? (
						<CurrentAppointment appointment={data.nextAppointment} />
					) : (
						<EmptyState
							icon={<ClipboardList className="size-8" />}
							title="No tienes citas programadas"
							action={
								<Link to="/horarios" className="font-semibold text-guinda-700 underline">
									Agendar una cita
								</Link>
							}
						/>
					)}
				</Section>
			)}

			<Section title="Acciones rápidas">
				<ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
					{ACTIONS.map(({ title, text, icon: Icon, to, primary }) => {
						const body = (
							<>
								<Icon className="size-6" aria-hidden="true" />
								<span className="mt-3 font-serif text-lg font-semibold">{title}</span>
								<span className="text-sm">{text}</span>
								{!to && <span className="mt-2 text-xs font-semibold uppercase">Próximamente</span>}
							</>
						);
						const style = "flex h-full flex-col rounded-lg p-4";
						return (
							<li key={title}>
								{to ? (
									<Link
										to={to}
										className={cn(
											style,
											primary
												? "bg-guinda-700 text-blanco hover:bg-guinda-900"
												: "bg-superficie-sutil text-texto ring-1 ring-texto/10 hover:ring-guinda-700",
										)}
									>
										{body}
									</Link>
								) : (
									<div aria-disabled="true" className={cn(style, "bg-superficie-sutil text-texto-secundario")}>
										{body}
									</div>
								)}
							</li>
						);
					})}
				</ul>
			</Section>

			<div className="grid items-start gap-5 lg:grid-cols-[2fr_1fr]">
				<Section title="Especialidades disponibles">
					<ul className="divide-y divide-texto/10">
						{specialties.data?.items.map((item) => (
							<li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
								<SpecialtyIcon id={item.id} />
								<div className="min-w-0 flex-1">
									<p className="font-semibold text-texto">{item.name}</p>
									<p className="text-sm text-texto-secundario">{item.description}</p>
								</div>
								{item.bookable ? (
									<StatusChip label={item.scheduleInfo} tone="neutral" />
								) : (
									<StatusChip label="24 horas, sin cita" tone="danger" />
								)}
							</li>
						))}
					</ul>
				</Section>
				<Section title="Normativa de cancelación" className="bg-superficie-sutil">
					<ul className="space-y-2 text-sm text-texto">
						{REGULATION.slice(0, 2).map((item) => (
							<li key={item.title}>
								<strong>{item.title}.</strong> {item.text}
							</li>
						))}
						<li>El límite informativo es de {CANCELLATION_LIMIT} cancelaciones por ciclo académico.</li>
					</ul>
				</Section>
			</div>
		</div>
	);
}
