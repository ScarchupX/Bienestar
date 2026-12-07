/**
 * Genera `seed/seed.sql` a partir de `seed/seed-data.ts` (research R16).
 * Los hashes usan el mismo formato que `src/worker/services/password.ts` (PBKDF2-SHA256,
 * 3 000 iteraciones, clave de 32 bytes). La sal se deriva del correo para que el archivo sea
 * reproducible: es aceptable solo porque las contraseñas demo son públicas.
 */
import { writeFileSync } from "node:fs";
import { searchTextOf } from "../src/shared/search";
import { SCHOOLS, SEED_CREATED_AT, SPECIALTIES, USERS, type SeedUser } from "../seed/seed-data";

const PBKDF2_ITERATIONS = 3000;

const toBase64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

async function hashFor(user: SeedUser) {
	const salt = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`seed:${user.email}`))).slice(0, 16);
	const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(user.password), "PBKDF2", false, ["deriveBits"]);
	const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS }, key, 256);
	return { hash: toBase64(new Uint8Array(bits)), salt: toBase64(salt) };
}

function sql(value: string | number | null): string {
	if (value === null) return "NULL";
	if (typeof value === "number") return String(value);
	return `'${value.replaceAll("'", "''")}'`;
}

function insert(table: string, row: Record<string, string | number | null>): string {
	const columns = Object.keys(row);
	return `INSERT OR IGNORE INTO ${table} (${columns.join(", ")}) VALUES (${columns.map((c) => sql(row[c]!)).join(", ")});`;
}

const lines: string[] = [
	"-- Generado por scripts/generate-seed.ts a partir de seed/seed-data.ts. NO EDITAR A MANO.",
	"-- Datos ficticios para local y demo (constitución IV). Nunca aplicar en producción.",
	"",
	"-- Especialidades",
	...SPECIALTIES.map((s) =>
		insert("especialidad", {
			id: s.id,
			name: s.name,
			description: s.description,
			schedule_info: s.scheduleInfo,
			bookable: s.bookable ? 1 : 0,
			weekdays: s.weekdays,
			opens_minute: s.opensMinute,
			closes_minute: s.closesMinute,
		}),
	),
	"",
	"-- Escuelas profesionales",
	...SCHOOLS.map((s) => insert("escuela_profesional", { id: s.id, name: s.name, faculty: s.faculty })),
	"",
	"-- Usuarios",
];

for (const user of USERS) {
	const { hash, salt } = await hashFor(user);
	lines.push(
		insert("usuario", {
			id: user.id,
			email: user.email,
			role: user.role,
			status: "active",
			first_names: user.firstNames,
			last_names: user.lastNames,
			dni: user.dni,
			phone: user.phone,
			search_text: searchTextOf(user.firstNames, user.lastNames),
			password_hash: hash,
			password_salt: salt,
			password_iterations: PBKDF2_ITERATIONS,
			password_changed_at: SEED_CREATED_AT,
			activated_at: SEED_CREATED_AT,
			created_at: SEED_CREATED_AT,
			updated_at: SEED_CREATED_AT,
		}),
	);
	if (user.role === "admin") lines.push(insert("administrador", { usuario_id: user.id, position: user.position }));
	if (user.role === "doctor")
		lines.push(insert("medico", { usuario_id: user.id, cmp: user.cmp, especialidad_id: user.especialidadId }));
	if (user.role === "student")
		lines.push(
			insert("estudiante", {
				usuario_id: user.id,
				student_code: user.studentCode,
				escuela_profesional_id: user.escuelaProfesionalId,
			}),
		);
}

writeFileSync("seed/seed.sql", `${lines.join("\n")}\n`, "utf8");
console.log(`seed/seed.sql generado: ${SPECIALTIES.length} especialidades, ${SCHOOLS.length} escuelas, ${USERS.length} usuarios.`);
