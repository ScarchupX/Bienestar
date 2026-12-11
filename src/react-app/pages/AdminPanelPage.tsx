/** "Panel de Control Administrativo": solo los indicadores (FR-028a; feature 005: FR-008). */
import { CalendarDays, GraduationCap, PackageOpen, ShieldCheck, Stethoscope } from "lucide-react";
import { Link, Navigate, useLocation } from "react-router";
import { useDashboard } from "../api/dashboard";
import { KpiCard } from "../components/KpiCard";

/** Direcciones de cuando todo era una sola página; ahora cada sección tiene la suya (FR-011). */
const MOVED: Record<string, string> = {
	"#usuarios": "/admin/usuarios",
	"#horarios": "/admin/horarios",
	"#correo-simulado": "/admin/correo",
	"#penalidades": "/admin/penalidades",
	"#farmacia": "/admin/farmacia",
	"#reportes": "/admin/reportes",
};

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
					<Link to="/admin/farmacia?alertas=1" className="font-semibold text-guinda-700 underline">
						Ver ítems
					</Link>
				}
			/>
		</div>
	);
}

export function AdminPanelPage() {
	const { hash, search } = useLocation();
	const moved = MOVED[hash];
	if (moved) return <Navigate to={{ pathname: moved, search }} replace />;

	return (
		<div className="mx-auto max-w-7xl space-y-6">
			<header className="sobre-guinda rounded-card bg-degradado-guinda p-6 text-blanco shadow-card sm:p-8">
				<p className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase">
					<ShieldCheck className="size-4" aria-hidden="true" />
					Dirección de Bienestar Universitario · UNSCH
				</p>
				<h1 className="mt-2 font-serif text-3xl font-bold sm:text-4xl">Panel de Control Administrativo</h1>
				<p className="mt-2 max-w-3xl text-blanco/90">
					Indicadores de los servicios de Bienestar. Cada función se abre desde el menú.
				</p>
			</header>
			<DashboardCards />
		</div>
	);
}
