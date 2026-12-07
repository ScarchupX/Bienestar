import { beforeAll, describe, expect, it } from "vitest";
import { apiFetch, createTestUser, json, loginAs } from "./helpers";

interface ListBody {
	items: Record<string, unknown>[];
	meta: { page: number; pageSize: number; total: number; totalPages: number };
	counts: { all: number; student: number; doctor: number; admin: number };
}

let admin: string;
// Apellido único para aislar los resultados de este archivo.
const TAG = `Zuñiga${Math.random().toString(36).slice(2, 7)}`;

beforeAll(async () => {
	admin = await loginAs(await createTestUser({ role: "admin" }));
	for (let i = 0; i < 12; i++) {
		await createTestUser({ role: "student", lastNames: `${TAG} Estudiante`, firstNames: `Nombre ${i}` });
	}
	await createTestUser({ role: "doctor", lastNames: `${TAG} Medico`, firstNames: "Carlos", code: "98765" });
	await createTestUser({ role: "admin", lastNames: `${TAG} Admin`, firstNames: "Rosa" });
	await createTestUser({ role: "student", lastNames: "QUISPE HUAMÁN", firstNames: "Juan Carlos", code: "27180001", dni: "45678912" });
});

async function list(query: string) {
	const response = await apiFetch(`/admin/users?${query}`, { cookie: admin });
	expect(response.status).toBe(200);
	return json<ListBody>(response);
}

describe("GET /admin/users (FR-028, R12)", () => {
	it("pagina de 10 en 10 con meta y conteos por pestaña con el filtro q", async () => {
		const first = await list(`q=${TAG}`);
		expect(first.items).toHaveLength(10);
		expect(first.meta).toEqual({ page: 1, pageSize: 10, total: 14, totalPages: 2 });
		expect(first.counts).toEqual({ all: 14, student: 12, doctor: 1, admin: 1 });
		const second = await list(`q=${TAG}&page=2`);
		expect(second.items).toHaveLength(4);
		expect(second.meta.page).toBe(2);
	});

	it("filtra por rol manteniendo los conteos de todas las pestañas", async () => {
		const doctors = await list(`q=${TAG}&role=doctor`);
		expect(doctors.items).toHaveLength(1);
		expect(doctors.meta.total).toBe(1);
		expect(doctors.counts.all).toBe(14);
	});

	it("busca por prefijo sin distinguir mayúsculas ni tildes: apellido, DNI, código y CMP", async () => {
		expect((await list("q=quispe")).items.map((row) => row.fullName)).toContain("QUISPE HUAMÁN, JUAN CARLOS");
		expect((await list("q=Quispe%20Huaman")).items).toHaveLength(1);
		expect((await list("q=4567891")).items).toHaveLength(1);
		expect((await list("q=2718")).items.some((row) => row.code === "27180001")).toBe(true);
		expect((await list("q=98765")).items.some((row) => row.code === "98765")).toBe(true);
	});

	it("sin resultados → items vacío", async () => {
		const body = await list("q=NoExisteNadieConEsteApellido");
		expect(body.items).toEqual([]);
		expect(body.meta.total).toBe(0);
		expect(body.counts.all).toBe(0);
	});

	it("cada fila tiene los campos de UserRow", async () => {
		const pending = await createTestUser({ role: "student", activated: false, lastNames: `${TAG}Pend X` });
		const [row] = (await list(`q=${TAG}Pend`)).items;
		expect(row).toEqual({
			id: pending.id,
			fullName: `${TAG.toLocaleUpperCase("es-PE")}PEND X, ANA LUCÍA`,
			initials: expect.any(String),
			email: pending.email,
			dni: pending.dni,
			code: pending.code,
			role: "student",
			roleLabel: "Estudiante",
			affiliation: { title: "Ingeniería de Sistemas", subtitle: expect.any(String) },
			status: "active",
			activationPending: true,
			version: 1,
		});
	});
});
