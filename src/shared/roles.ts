/** Roles, etiquetas y menú por rol (FR-009, FR-011, FR-005). */

export const ROLES = ["student", "doctor", "admin"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
	student: "Estudiante",
	doctor: "Médico",
	admin: "Administrador",
};

export type MenuIcon =
	| "home"
	| "appointments"
	| "schedules"
	| "clinical-history"
	| "prescriptions"
	| "agenda"
	| "admin-panel"
	| "users"
	| "mail"
	| "penalties"
	| "pharmacy"
	| "reports"
	| "profile";

export interface MenuItem {
	label: string;
	path: string;
	icon: MenuIcon;
	/** false = módulo de una feature posterior: se muestra como "Próximamente". */
	available: boolean;
}

const HOME: MenuItem = { label: "Inicio", path: "/inicio", icon: "home", available: true };
const PROFILE: MenuItem = { label: "Mi Perfil", path: "/perfil", icon: "profile", available: true };
const CLINICAL_HISTORY: MenuItem = {
	label: "Historial Clínico",
	path: "/historial",
	icon: "clinical-history",
	available: true,
};

/** Menú lateral de cada rol, exactamente según FR-011. */
export const MENU_BY_ROLE: Record<Role, MenuItem[]> = {
	student: [
		HOME,
		{ label: "Mis Citas", path: "/citas", icon: "appointments", available: true },
		{ label: "Horarios Disponibles", path: "/horarios", icon: "schedules", available: true },
		CLINICAL_HISTORY,
		{ label: "Recetas Médicas", path: "/recetas", icon: "prescriptions", available: true },
		PROFILE,
	],
	doctor: [
		HOME,
		{ label: "Agenda de Citas", path: "/agenda", icon: "agenda", available: true },
		CLINICAL_HISTORY,
		PROFILE,
	],
	// El panel es el inicio del administrador: no lleva "Inicio" (feature 005: FR-007, FR-007a).
	admin: [
		{ label: "Panel Administrativo", path: "/admin", icon: "admin-panel", available: true },
		{ label: "Usuarios", path: "/admin/usuarios", icon: "users", available: true },
		{ label: "Horarios de Atención", path: "/admin/horarios", icon: "schedules", available: true },
		{ label: "Correo Simulado", path: "/admin/correo", icon: "mail", available: true },
		{ label: "Penalidades", path: "/admin/penalidades", icon: "penalties", available: true },
		{ label: "Farmacia", path: "/admin/farmacia", icon: "pharmacy", available: true },
		{ label: "Reportes", path: "/admin/reportes", icon: "reports", available: true },
		PROFILE,
	],
};

/** Página de inicio de cada rol (FR-005, FR-015; feature 005: FR-007a). */
export function homePathFor(role: Role): string {
	return role === "admin" ? "/admin" : "/inicio";
}

/** ¿Puede el rol ver la ruta interna `path`? Se usa para volver a la página solicitada (FR-005). */
export function canAccessPath(role: Role, path: string): boolean {
	const pathname = path.split(/[?#]/)[0] ?? "";
	return MENU_BY_ROLE[role].some(
		(item) => item.available && (pathname === item.path || pathname.startsWith(`${item.path}/`)),
	);
}

/**
 * Iniciales para el avatar (sin fotos reales, Ley 29733). Como en el prototipo: inicial de cada
 * apellido ("QUISPE HUAMÁN" → "QH"); con un solo apellido, apellido + nombre.
 */
export function initialsOf(firstNames: string, lastNames: string): string {
	const surnames = lastNames.trim().split(/\s+/).filter(Boolean);
	const names = firstNames.trim().split(/\s+/).filter(Boolean);
	const letters =
		surnames.length >= 2
			? [surnames[0], surnames[1]]
			: [surnames[0] ?? names[1], names[0]];
	return letters
		.map((word) => (word ?? "").charAt(0))
		.join("")
		.toLocaleUpperCase("es-PE");
}
