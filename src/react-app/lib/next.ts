import { canAccessPath, type Role } from "@shared/roles";

/**
 * Ruta interna segura para `?next=`: debe empezar por "/" y no por "//" ni "/\\" (CHK008), y el
 * rol debe poder verla. Si no, la página de inicio del rol.
 */
export function nextPathFor(next: string | null, role: Role, homePath: string): string {
	if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return homePath;
	return canAccessPath(role, next) ? next : homePath;
}
