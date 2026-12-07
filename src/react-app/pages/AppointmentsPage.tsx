/** Mis Citas Médicas (CU-08; prototipo 02-mis-citas). */
import type { AppointmentTab } from "@shared/appointments";
import { formatDate } from "@shared/datetime";
import { CalendarCheck, CalendarClock, CalendarDays, CalendarPlus, Search, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { useAppointments } from "../api/appointments";
import { AppointmentCard } from "../components/AppointmentCard";
import { EmptyState } from "../components/EmptyState";
import { KpiCard } from "../components/KpiCard";
import { Pagination } from "../components/Pagination";
import { RegulationPanel } from "../components/RegulationPanel";
import { Tabs } from "../components/Tabs";
import { TextField } from "../components/TextField";
import { AppointmentActionButtons } from "./appointments/AppointmentActionButtons";

const TABS: { key: AppointmentTab; label: string }[] = [
	{ key: "all", label: "Todas las Citas" },
	{ key: "scheduled", label: "Programadas" },
	{ key: "attended", label: "Atendidas" },
	{ key: "cancelled", label: "Canceladas" },
];

function BookLink() {
	return (
		<Link
			to="/horarios"
			className="inline-flex items-center gap-2 rounded-lg bg-guinda-700 px-4 py-2.5 font-semibold text-blanco hover:bg-guinda-900"
		>
			<CalendarPlus className="size-5" aria-hidden="true" />
			Agendar Nueva Cita
		</Link>
	);
}

export function AppointmentsPage() {
	const [tab, setTab] = useState<AppointmentTab>("all");
	const [search, setSearch] = useState("");
	const [page, setPage] = useState(1);
	const list = useAppointments({ tab, q: search.trim(), page });
	const data = list.data;

	return (
		<div className="mx-auto max-w-6xl space-y-5">
			<header className="flex flex-wrap items-end justify-between gap-3">
				<div>
					<p className="text-xs font-semibold tracking-wider text-guinda-700 uppercase">
						Servicio Médico • Dirección de Bienestar Universitario
					</p>
					<h1 className="font-serif text-3xl font-bold text-texto">Mis Citas Médicas</h1>
					<p className="mt-1 max-w-2xl text-sm text-texto-secundario">
						Consulta, reprograma y gestiona tus reservas de atención. Mantén tus citas al día para evitar penalidades.
					</p>
				</div>
				<BookLink />
			</header>

			{list.isError && (
				<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm text-guinda-800">
					{list.error.message}
				</p>
			)}

			{data && (
				<div role="group" aria-label="Indicadores de mis citas" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
					<KpiCard label="Total registradas" value={data.kpis.total} icon={CalendarDays} />
					<KpiCard
						label="Próxima activa"
						value={data.kpis.upcoming}
						hint={data.kpis.nextStartsAt ? `La más cercana: ${formatDate(data.kpis.nextStartsAt)}` : "Sin citas próximas"}
						icon={CalendarClock}
					/>
					<KpiCard label="Atenciones del año" value={data.kpis.attendedThisYear} icon={CalendarCheck} />
					<KpiCard
						label="Faltas / Sanciones"
						value={data.kpis.noShows}
						hint={data.kpis.hasActivePenalty ? "Tienes una sanción activa" : "Sin sanción activa"}
						icon={ShieldAlert}
					/>
				</div>
			)}

			<div className="flex flex-wrap items-end justify-between gap-3 rounded-card bg-superficie p-4 shadow-card">
				<Tabs
					label="Estado de las citas"
					tone="brand"
					value={tab}
					onChange={(key) => {
						setTab(key);
						setPage(1);
					}}
					items={TABS.map((item) => ({
						key: item.key,
						label: (
							<>
								{item.label} <span className="ml-1 rounded-full bg-chip-rosa px-1.5 text-xs text-guinda-800">{data?.counts[item.key] ?? "…"}</span>
							</>
						),
					}))}
				/>
				<div className="relative w-full sm:w-80">
					<TextField
						label="Buscar por médico o especialidad"
						type="search"
						value={search}
						maxLength={60}
						onChange={(event) => {
							setSearch(event.target.value);
							setPage(1);
						}}
					/>
					<Search className="pointer-events-none absolute right-3 bottom-3.5 size-4 text-texto-secundario" aria-hidden="true" />
				</div>
			</div>

			<div className="grid items-start gap-5 lg:grid-cols-[1fr_19rem]">
				<div className="space-y-4">
					{!data && !list.isError && (
						<p role="status" className="text-sm text-texto-secundario">
							Cargando tus citas…
						</p>
					)}
					{data?.items.length === 0 &&
						(data.counts.all === 0 ? (
							<div className="rounded-card bg-superficie shadow-card">
								<EmptyState title="Todavía no tienes citas" description="Reserva tu primera atención en línea." action={<BookLink />} />
							</div>
						) : (
							<div className="rounded-card bg-superficie shadow-card">
								<EmptyState title="No hay citas que coincidan" description="Prueba con otra pestaña u otra búsqueda." />
							</div>
						))}
					{data?.items.map((item) => <AppointmentCard key={item.id} appointment={item} actions={<AppointmentActionButtons appointment={item} />} />)}
					{data && data.meta.totalPages > 1 && <Pagination {...data.meta} onPageChange={setPage} noun="citas" />}
				</div>
				<RegulationPanel />
			</div>
		</div>
	);
}
