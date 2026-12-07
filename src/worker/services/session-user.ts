/** Datos del usuario de la sesión para la estructura común (SessionUser, FR-013). */
import { initialsOf, ROLE_LABELS, type Role } from "@shared/roles";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { administrador, escuelaProfesional, especialidad, estudiante, medico, usuario } from "../db/schema";

export interface SessionUser {
	id: string;
	email: string;
	role: Role;
	roleLabel: string;
	firstNames: string;
	lastNames: string;
	initials: string;
	/** Escuela profesional, especialidad o cargo, según el rol. */
	subtitle: string | null;
	/** Código visible en la barra lateral: código de estudiante o CMP. */
	code: string | null;
}

interface ProfileInfo {
	subtitle: string | null;
	code: string | null;
}

/** Perfil del rol del usuario, o null si falta (cuenta "sin rol", FR-003). */
export async function loadRoleProfile(db: Db, userId: string, role: Role): Promise<ProfileInfo | null> {
	if (role === "student") {
		const [row] = await db
			.select({ code: estudiante.studentCode, subtitle: escuelaProfesional.name })
			.from(estudiante)
			.innerJoin(escuelaProfesional, eq(escuelaProfesional.id, estudiante.escuelaProfesionalId))
			.where(eq(estudiante.usuarioId, userId))
			.limit(1);
		return row ?? null;
	}
	if (role === "doctor") {
		const [row] = await db
			.select({ code: medico.cmp, subtitle: especialidad.name })
			.from(medico)
			.innerJoin(especialidad, eq(especialidad.id, medico.especialidadId))
			.where(eq(medico.usuarioId, userId))
			.limit(1);
		return row ? { subtitle: row.subtitle, code: `CMP ${row.code}` } : null;
	}
	const [row] = await db
		.select({ position: administrador.position })
		.from(administrador)
		.where(eq(administrador.usuarioId, userId))
		.limit(1);
	return row ? { subtitle: row.position, code: null } : null;
}

export function toSessionUser(
	user: Pick<typeof usuario.$inferSelect, "id" | "email" | "role" | "firstNames" | "lastNames">,
	profile: ProfileInfo | null,
): SessionUser {
	return {
		id: user.id,
		email: user.email,
		role: user.role,
		roleLabel: ROLE_LABELS[user.role],
		firstNames: user.firstNames,
		lastNames: user.lastNames,
		initials: initialsOf(user.firstNames, user.lastNames),
		subtitle: profile?.subtitle ?? null,
		code: profile?.code ?? null,
	};
}
