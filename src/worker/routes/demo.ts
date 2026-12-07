/** Cuentas del panel "Accesos de Prueba" del login: solo con DEMO_MODE=true (FR-008, R15). */
import { Hono } from "hono";
import { DEMO_PASSWORDS, USERS, type SeedUser } from "../../../seed/seed-data";
import type { AppEnv } from "../env";
import { AppError } from "../errors";

const DEMO_EMAILS = ["estudiante1.demo@unsch.edu.pe", "medico.general.demo@unsch.edu.pe", "admin.demo@unsch.edu.pe"];

/** "Diego Ángel" + "Prueba Ejemplo" → "Diego Á. Prueba E." */
function shortName(firstNames: string, lastNames: string): string {
	const abbreviate = (words: string[]) =>
		words.map((word, index) => (index === 0 ? word : `${word.charAt(0)}.`)).join(" ");
	return `${abbreviate(firstNames.split(/\s+/))} ${abbreviate(lastNames.split(/\s+/))}`;
}

function detailOf(user: SeedUser): string {
	if (user.role === "student") return `Cód. ${user.studentCode}`;
	if (user.role === "doctor") return `CMP ${user.cmp}`;
	return user.position;
}

const ACCOUNTS = DEMO_EMAILS.map((email) => USERS.find((user) => user.email === email)!).map((user) => ({
	role: user.role,
	displayName: shortName(user.firstNames, user.lastNames),
	email: user.email,
	password: DEMO_PASSWORDS[user.role],
	detail: detailOf(user),
}));

export const demoRoutes = new Hono<AppEnv>().get("/demo/accounts", (c) => {
	if (!c.get("config").demoMode) throw new AppError("NOT_FOUND");
	return c.json({ accounts: ACCOUNTS });
});
