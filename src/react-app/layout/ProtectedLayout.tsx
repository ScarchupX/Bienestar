/** Estructura de las rutas protegidas conectada a la sesión (FR-011, FR-013, FR-014). */
import { MENU_BY_ROLE, type Role } from "@shared/roles";
import type { ReactNode } from "react";
import { Outlet, useMatches } from "react-router";
import { useLogout, useSession, type SessionUser } from "../api/session";
import { AssistantWidget } from "../components/AssistantWidget";
import { ForbiddenPage } from "../pages/ForbiddenPage";
import { AppShell } from "./AppShell";
import type { Crumb } from "./Breadcrumbs";

/** `handle` de cada ruta protegida: miga de pan y roles permitidos. */
export interface RouteHandle {
	crumb?: string;
	roles?: Role[];
}

function fullName(user: SessionUser): string {
	return `${user.lastNames}, ${user.firstNames}`;
}

export function ProtectedLayout({ children }: { children?: ReactNode }) {
	const { data } = useSession();
	const logout = useLogout();
	const matches = useMatches();
	if (!data) return null; // el loader garantiza la sesión; esto solo cubre la carrera al cerrar sesión
	const { user } = data;

	const handles = matches.map((match) => match.handle as RouteHandle | undefined);
	const home: Crumb =
		user.role === "admin" ? { label: "Panel Administrativo", to: "/admin" } : { label: "Inicio", to: "/inicio" };
	const crumbs: Crumb[] = [home];
	for (const handle of handles) {
		if (handle?.crumb && handle.crumb !== "Inicio" && handle.crumb !== home.label) crumbs.push({ label: handle.crumb });
	}
	if (crumbs.length === 1) crumbs[0] = { label: home.label };
	const allowed = handles.every((handle) => !handle?.roles || handle.roles.includes(user.role));

	return (
		<AppShell
			menu={MENU_BY_ROLE[user.role]}
			breadcrumbs={crumbs}
			user={{ fullName: fullName(user), roleLabel: user.roleLabel, subtitle: user.subtitle, initials: user.initials }}
			userCode={user.code}
			onLogout={() => logout.mutate()}
			loggingOut={logout.isPending}
		>
			{allowed ? (children ?? <Outlet />) : <ForbiddenPage />}
			{user.role === "student" && (
				<>
					{/* Espacio para que el botón flotante no tape el final de la página (FR-016). */}
					<div className="h-16 print:hidden" aria-hidden="true" />
					<AssistantWidget key={user.id} />
				</>
			)}
		</AppShell>
	);
}
