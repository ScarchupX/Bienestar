import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";

const DB = env.DB;
const now = Date.now();

function insertUser(overrides: Record<string, unknown> = {}) {
	const row = {
		id: crypto.randomUUID(),
		email: `u${Math.random().toString(36).slice(2, 10)}@unsch.edu.pe`,
		role: "student",
		status: "active",
		first_names: "Ana",
		last_names: "Prueba",
		dni: String(Math.floor(10_000_000 + Math.random() * 89_999_999)),
		search_text: "prueba ana",
		created_at: now,
		updated_at: now,
		...overrides,
	};
	const columns = Object.keys(row);
	return DB.prepare(
		`INSERT INTO usuario (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
	)
		.bind(...Object.values(row))
		.run();
}

describe("restricciones de la base de datos (constitución V)", () => {
	let existing: { email: string; dni: string };

	beforeAll(async () => {
		existing = { email: "existente@unsch.edu.pe", dni: "11112222" };
		await insertUser(existing);
	});

	it("acepta un usuario válido", async () => {
		await expect(insertUser()).resolves.toBeTruthy();
	});

	it("rechaza un correo que no termina en @unsch.edu.pe", async () => {
		await expect(insertUser({ email: "ana@gmail.com" })).rejects.toThrow();
	});

	it("rechaza un DNI de 7 dígitos o con letras", async () => {
		await expect(insertUser({ dni: "1234567" })).rejects.toThrow();
		await expect(insertUser({ dni: "1234567A" })).rejects.toThrow();
	});

	it("rechaza un rol o un estado fuera del catálogo", async () => {
		await expect(insertUser({ role: "pharmacist" })).rejects.toThrow();
		await expect(insertUser({ status: "deleted" })).rejects.toThrow();
	});

	it("rechaza un correo o un DNI duplicados", async () => {
		await expect(insertUser({ email: existing.email })).rejects.toThrow();
		await expect(insertUser({ dni: existing.dni })).rejects.toThrow();
	});

	it("rechaza un perfil con usuario_id inexistente (clave foránea)", async () => {
		await DB.prepare("INSERT OR IGNORE INTO escuela_profesional (id, name, faculty) VALUES (?, ?, ?)")
			.bind("esc-prueba", "Escuela de Prueba", "Facultad de Prueba")
			.run();
		await expect(
			DB.prepare("INSERT INTO estudiante (usuario_id, student_code, escuela_profesional_id) VALUES (?, ?, ?)")
				.bind("no-existe", "20240001", "esc-prueba")
				.run(),
		).rejects.toThrow();
	});

	it("evento_seguridad es de solo lectura: UPDATE y DELETE fallan (FR-034a)", async () => {
		const id = crypto.randomUUID();
		await DB.prepare("INSERT INTO evento_seguridad (id, type, occurred_at) VALUES (?, 'LOGOUT', ?)")
			.bind(id, now)
			.run();
		await expect(
			DB.prepare("UPDATE evento_seguridad SET type = 'LOGIN_SUCCEEDED' WHERE id = ?").bind(id).run(),
		).rejects.toThrow(/solo lectura/);
		await expect(DB.prepare("DELETE FROM evento_seguridad WHERE id = ?").bind(id).run()).rejects.toThrow(
			/solo lectura/,
		);
	});
});
