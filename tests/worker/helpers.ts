/** Utilidades de las pruebas de la API (D1 local, datos ficticios). */
import { env } from "cloudflare:workers";
import type { Role } from "@shared/roles";
import app from "../../src/worker/index";
import { hashPassword } from "../../src/worker/services/password";

export const ORIGIN = "http://localhost";
export const DEFAULT_PASSWORD = "Prueba2026";

let counter = 0;
function uniqueDigits(length: number): string {
	counter += 1;
	const base = `${Date.now()}${counter}${Math.floor(Math.random() * 1e6)}`;
	return base.slice(-length).padStart(length, "1");
}

/** Catálogos mínimos: una escuela y dos especialidades (una sin cita). Idempotente. */
export async function seedCatalogs(): Promise<void> {
	await env.DB.batch([
		env.DB.prepare("INSERT OR IGNORE INTO escuela_profesional (id, name, faculty) VALUES (?, ?, ?)").bind(
			"esc-sistemas",
			"Ingeniería de Sistemas",
			"Facultad de Ingeniería de Minas, Geología y Civil",
		),
		env.DB.prepare(
			"INSERT OR IGNORE INTO especialidad (id, name, description, schedule_info, bookable, weekdays, opens_minute, closes_minute) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		).bind("esp-medicina", "Medicina General", "Consulta general", "Lun–Vie 08:00–18:00", 1, 31, 480, 1080),
		env.DB.prepare(
			"INSERT OR IGNORE INTO especialidad (id, name, description, schedule_info, bookable, weekdays, opens_minute, closes_minute) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		).bind("esp-topico", "Tópico de Urgencias", "Atención inmediata", "Todos los días, 24 h, sin cita", 0, 127, 0, 1440),
	]);
}

export interface TestUser {
	id: string;
	email: string;
	password: string;
	role: Role;
	dni: string;
	firstNames: string;
	lastNames: string;
	code: string | null;
}

export interface CreateTestUserOptions {
	role?: Role;
	status?: "active" | "suspended" | "inactive";
	activated?: boolean;
	password?: string;
	withProfile?: boolean;
	firstNames?: string;
	lastNames?: string;
	email?: string;
	dni?: string;
	code?: string;
}

/** Inserta usuario + perfil del rol (+ catálogos mínimos). */
export async function createTestUser(options: CreateTestUserOptions = {}): Promise<TestUser> {
	await seedCatalogs();
	const role = options.role ?? "student";
	const id = crypto.randomUUID();
	const password = options.password ?? DEFAULT_PASSWORD;
	const activated = options.activated ?? true;
	const dni = options.dni ?? uniqueDigits(8);
	const email = options.email ?? `prueba.${id.slice(0, 8)}@unsch.edu.pe`;
	const firstNames = options.firstNames ?? "Ana Lucía";
	const lastNames = options.lastNames ?? `Prueba ${id.slice(0, 4)}`;
	const now = Date.now();
	const stored = activated ? await hashPassword(password) : null;
	const searchText = `${lastNames} ${firstNames}`
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase();

	const statements = [
		env.DB.prepare(
			`INSERT INTO usuario (id, email, role, status, status_reason, first_names, last_names, dni, search_text,
				password_hash, password_salt, password_iterations, password_changed_at, activated_at, created_at, updated_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		).bind(
			id,
			email,
			role,
			options.status ?? "active",
			options.status && options.status !== "active" ? "Motivo de prueba" : null,
			firstNames,
			lastNames,
			dni,
			searchText,
			stored?.hash ?? null,
			stored?.salt ?? null,
			stored?.iterations ?? null,
			activated ? now : null,
			activated ? now : null,
			now,
			now,
		),
	];

	let code: string | null = null;
	if (options.withProfile ?? true) {
		if (role === "student") {
			code = options.code ?? uniqueDigits(8);
			statements.push(
				env.DB.prepare("INSERT INTO estudiante (usuario_id, student_code, escuela_profesional_id) VALUES (?, ?, ?)").bind(
					id,
					code,
					"esc-sistemas",
				),
			);
		} else if (role === "doctor") {
			code = options.code ?? uniqueDigits(6);
			statements.push(
				env.DB.prepare("INSERT INTO medico (usuario_id, cmp, especialidad_id) VALUES (?, ?, ?)").bind(id, code, "esp-medicina"),
			);
		} else {
			statements.push(env.DB.prepare("INSERT INTO administrador (usuario_id, position) VALUES (?, ?)").bind(id, "Jefe de la DBU"));
		}
	}
	await env.DB.batch(statements);
	return { id, email, password, role, dni, firstNames, lastNames, code };
}

export interface ApiFetchOptions {
	method?: string;
	body?: unknown;
	cookie?: string;
	headers?: Record<string, string>;
	env?: Record<string, unknown>;
}

/** Llama a la API con un `Origin` válido (y la cookie de sesión si se indica). */
export function apiFetch(path: string, options: ApiFetchOptions = {}): Promise<Response> {
	const headers: Record<string, string> = { Origin: ORIGIN, ...options.headers };
	if (options.body !== undefined) headers["Content-Type"] = "application/json";
	if (options.cookie) headers.Cookie = options.cookie;
	return Promise.resolve(
		app.request(
			`/api/v1${path}`,
			{
				method: options.method ?? (options.body !== undefined ? "POST" : "GET"),
				headers,
				body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
			},
			{ ...env, ...options.env },
		),
	);
}

/** Extrae `nombre=valor` de la cabecera Set-Cookie. */
export function cookieFrom(response: Response): string {
	const header = response.headers.get("Set-Cookie") ?? "";
	return header.split(";")[0] ?? "";
}

/** Inicia sesión y devuelve la cookie lista para `apiFetch`. */
export async function loginAs(user: Pick<TestUser, "email" | "password">): Promise<string> {
	const response = await apiFetch("/auth/login", { body: { email: user.email, password: user.password } });
	if (response.status !== 200) {
		throw new Error(`loginAs falló con ${response.status}: ${await response.text()}`);
	}
	return cookieFrom(response);
}

export async function json<T = Record<string, unknown>>(response: Response): Promise<T> {
	return (await response.json()) as T;
}
