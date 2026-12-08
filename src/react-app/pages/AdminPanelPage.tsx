/** "Panel de Control Administrativo" (FR-028a, 05-panel-admin-farmacia.png). */
import { CalendarDays, GraduationCap, PackageOpen, ShieldCheck, Stethoscope } from "lucide-react";
import { useEffect } from "react";
import { Link, useLocation } from "react-router";
import { useDashboard } from "../api/dashboard";
import { KpiCard } from "../components/KpiCard";
import { OutboxSection } from "./admin/OutboxSection";
import { PenaltiesSection } from "./admin/PenaltiesSection";
import { PharmacySection } from "./admin/PharmacySection";
import { ReportsSection } from "./admin/ReportsSection";
import { SchedulesSection } from "./admin/SchedulesSection";
import { UsersSection } from "./admin/UsersSection";

const SECTIONS = [
	{ id: "usuarios", label: "Gestión de Usuarios, Roles y Permisos" },
	{ id: "horarios", label: "Gestión de Horarios de Atención" },
	{ id: "correo-simulado", label: "Bandeja de correo simulada" },
	{ id: "penalidades", label: "Control de Penalidades" },
	{ id: "farmacia", label: "Farmacia e Inventario" },
	{ id: "reportes", label: "Reportes" },
];

function DashboardCards() {
	const { data, error } = useDashboard();
	if (error) {
		return (
			<p role="alert" className="text-rojo-600">
				{error.message}
			</p>
		);
	}
	return (
		<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
			<KpiCard icon={GraduationCap} label="Población estudiantil" value={data?.students ?? "…"} hint="estudiantes activos" />
			<KpiCard
				icon={Stethoscope}
				label="Cuerpo médico activo"
				value={data?.doctors.active ?? "…"}
				hint={data && `${data.doctors.onShiftToday} atienden hoy`}
			/>
			<KpiCard
				icon={CalendarDays}
				label="Demanda del día"
				value={data?.today.total ?? "…"}
				hint={data && `${data.today.attended} atendidas · ${data.today.pending} pendientes`}
			/>
			<KpiCard
				icon={PackageOpen}
				label="Alertas de farmacia"
				value={data?.pharmacyAlerts ?? "…"}
				hint={
					<Link to="?alertas=1#farmacia" className="font-semibold text-guinda-700 underline">
						Ver ítems
					</Link>
				}
			/>
		</div>
	);
}

export function AdminPanelPage() {
	const { hash } = useLocation();

	// Enlace directo a cada sección (#usuarios, #horarios, #penalidades, #farmacia, #reportes).
	useEffect(() => {
		if (!hash) return;
		document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
	}, [hash]);

	return (
		<div className="mx-auto max-w-7xl space-y-6">
			<header className="sobre-guinda rounded-card bg-degradado-guinda p-6 text-blanco shadow-card sm:p-8">
				<p className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase">
					<ShieldCheck className="size-4" aria-hidden="true" />
					Dirección de Bienestar Universitario · UNSCH
				</p>
				<h1 className="mt-2 font-serif text-3xl font-bold sm:text-4xl">Panel de Control Administrativo</h1>
				<p className="mt-2 max-w-3xl text-blanco/90">
					Gestión integral de usuarios institucionales, roles y permisos de acceso a los servicios de Bienestar.
				</p>
				<nav aria-label="Secciones del panel" className="mt-5">
					<ul className="flex flex-wrap gap-2">
						{SECTIONS.map((section) => (
							<li key={section.id}>
								<a
									href={`#${section.id}`}
									className="inline-block rounded-lg bg-blanco/15 px-3 py-1.5 text-sm font-semibold hover:bg-blanco/25"
								>
									{section.label}
								</a>
							</li>
						))}
					</ul>
				</nav>
			</header>
			<DashboardCards />
			<UsersSection />
			<SchedulesSection />
			<OutboxSection />
			<PenaltiesSection />
			<PharmacySection />
			<ReportsSection />
		</div>
	);
}
