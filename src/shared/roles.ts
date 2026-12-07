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
	available: false,
};

/** Menú lateral de cada rol, exactamente según FR-011. */
export const MENU_BY_ROLE: Record<Role, MenuItem[]> = {
	student: [
		HOME,
		{ label: "Mis Citas", path: "/citas", icon: "appointments", available: false },
		{ label: "Horarios Disponibles", path: "/horarios", icon: "schedules", available: false },
		CLINICAL_HISTORY,
		{ label: "Recetas Médicas", path: "/recetas", icon: "prescriptions", available: false },
		PROFILE,
	],
	doctor: [
		HOME,
		{ label: "Agenda de Citas", path: "/agenda", icon: "agenda", available: false },
		CLINICAL_HISTORY,
		PROFILE,
	],
	admin: [
		HOME,
		{ label: "Panel Administrativo", path: "/admin", icon: "admin-panel", available: true },
		PROFILE,
	],
};

/** Página de inicio: la misma ruta para todos; su contenido depende del rol (FR-005, FR-015). */
export const HOME_PATH = "/inicio";

export function homePathFor(_role: Role): string {
	return HOME_PATH;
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
