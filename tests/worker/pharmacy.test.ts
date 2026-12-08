/** Catálogo, lotes, alertas, bajas y kardex (contracts/pharmacy.md; FR-015 a FR-018, FR-020; RN12). */
import { addLimaDays, limaToUtc, utcToLimaParts } from "@shared/datetime";
import type { ApiErrorBody } from "@shared/errors";
import type { KardexList, MedicationList, MedicationStock } from "@shared/pharmacy";
import { beforeAll, describe, expect, it } from "vitest";
import { createSessionDoctor, insertMedication } from "./clinical-helpers";
import { insertLot, movementsOf } from "./dbu-helpers";
import { apiFetch, json } from "./helpers";
import { createAdmin, createStudent, DAY, row } from "./schedule-helpers";

let admin: Awaited<ReturnType<typeof createAdmin>>;
beforeAll(async () => {
	admin = await createAdmin();
});

const call = (path: string, body?: unknown, method = body === undefined ? "GET" : "POST") =>
	apiFetch(path, { method, cookie: admin.cookie, body });
const errorOf = async (response: Response) => (await json<ApiErrorBody>(response)).error.code;
const unique = () => `T-${crypto.randomUUID().slice(0, 8)}`;
const nextYear = () => addLimaDays(utcToLimaParts(Date.now()).date, 365);

async function create(over: Record<string, unknown> = {}): Promise<MedicationStock> {
	const code = unique();
	const response = await call("/admin/medications", { code, name: `Fármaco ${code}`, presentation: "Tableta", minStock: 10, ...over });
	expect(response.status).toBe(201);
	return json<MedicationStock>(response);
}

const find = async (query: string) => (await json<MedicationList>(await call(`/admin/medications?${query}`))).items;
const one = async (medication: MedicationStock) => (await find(`q=${medication.code}`))[0]!;

const lot = (id: string, over: Record<string, unknown> = {}) =>
	call(`/admin/medications/${id}/lots`, { requestId: crypto.randomUUID(), number: "A1", quantity: 5, expiresOn: nextYear(), ...over });

describe("catálogo (FR-015)", () => {
	it("crea y edita; el código repetido y la versión anterior se rechazan sin cambiar nada", async () => {
		const medication = await create();
		expect(medication).toMatchObject({ available: 0, lowStock: true, version: 1, lots: [] });
		const repeated = await call("/admin/medications", { code: medication.code, name: "Otro", presentation: "Sobre", minStock: 1 });
		expect(await errorOf(repeated)).toBe("MEDICATION_CODE_TAKEN");

		const edit = (name: string, version: number, code = medication.code) =>
			call(`/admin/medications/${medication.id}`, { code, name, presentation: "Tableta", minStock: 3, version }, "PUT");
		expect(await (await edit("Nombre nuevo", 1)).json()).toMatchObject({ name: "Nombre nuevo", version: 2, minStock: 3 });
		const stale = await edit("Pisado", 1);
		expect(stale.status).toBe(409);
		expect(await errorOf(stale)).toBe("MEDICATION_CHANGED");
		expect((await one(medication)).name).toBe("Nombre nuevo");
		const other = await create();
		expect(await errorOf(await edit("x", 2, other.code))).toBe("MEDICATION_CODE_TAKEN");
		expect(
			(await call("/admin/medications/no-existe", { code: "Z", name: "z", presentation: "z", minStock: 0, version: 1 }, "PUT")).status,
		).toBe(404);
	});

	it("busca por código o nombre sin tildes y filtra los que tienen alerta", async () => {
		const quiet = await create({ name: `Solución ${unique()}`, minStock: 0 });
		await lot(quiet.id, { quantity: 50 });
		expect((await find(`q=${encodeURIComponent(quiet.name.replace("ó", "o").toUpperCase())}`)).map((item) => item.id)).toEqual([quiet.id]);
		const low = await create();
		const inAlert = (await find("alert=true&q=" + low.code)).map((item) => item.id);
		expect(inAlert).toEqual([low.id]);
		expect(await find("alert=true&q=" + quiet.code)).toEqual([]);
	});
});

describe("disponible y alertas (FR-016, FR-017)", () => {
	it("suma solo lotes vigentes, alerta con disponible igual al mínimo, 89 días sí y 90 no, y vencidos con existencias", async () => {
		const flags = async (days: number, quantity: number) => {
			const id = await insertMedication({ stock: 0, minStock: 0 });
			await insertLot(id, { quantity: 20 });
			await insertLot(id, { quantity, expiresAt: Date.now() + days * DAY });
			const { code } = (await row<{ code: string }>("SELECT code FROM medicamento WHERE id = ?", id))!;
			const [item] = await find(`q=${code}`);
			const added = item!.lots.find((entry) => entry.quantity === quantity)!;
			const alert = (await find(`alert=true&q=${code}`)).length === 1;
			return { alert, expiringSoon: added.expiringSoon, expired: added.expired, available: item!.available };
		};
		expect(await flags(89, 3)).toEqual({ alert: true, expiringSoon: true, expired: false, available: 23 });
		expect(await flags(90.01, 3)).toEqual({ alert: false, expiringSoon: false, expired: false, available: 23 });
		expect(await flags(-1, 3)).toEqual({ alert: true, expiringSoon: false, expired: true, available: 20 });
		expect(await flags(-1, 0)).toEqual({ alert: false, expiringSoon: false, expired: true, available: 20 });

		const medication = await create({ minStock: 5 });
		await lot(medication.id, { quantity: 5 });
		expect(await one(medication)).toMatchObject({ available: 5, lowStock: true });
		await lot(medication.id, { quantity: 1 });
		expect(await one(medication)).toMatchObject({ available: 6, lowStock: false });
	});
});

describe("ingresos y bajas (FR-018, FR-020)", () => {
	it("suma al mismo lote si coincide el vencimiento, es idempotente y rechaza fechas pasadas", async () => {
		const medication = await create();
		const requestId = crypto.randomUUID();
		const first = await lot(medication.id, { requestId });
		expect(first.status).toBe(201);
		expect((await lot(medication.id, { requestId })).status).toBe(200);
		expect((await lot(medication.id, { quantity: 2 })).status).toBe(201);
		const stored = await one(medication);
		expect(stored.lots).toHaveLength(1);
		expect(stored.lots[0]).toMatchObject({ number: "A1", quantity: 7, expiresAt: limaToUtc(addLimaDays(nextYear(), 1)) });
		const mismatch = await lot(medication.id, { expiresOn: addLimaDays(nextYear(), 1) });
		expect(await errorOf(mismatch)).toBe("LOT_EXPIRY_MISMATCH");
		expect((await lot(medication.id, { number: "B2", expiresOn: utcToLimaParts(Date.now()).date })).status).toBe(400);
		expect((await lot("no-existe")).status).toBe(404);
		expect(await movementsOf(medication.id)).toHaveLength(2);
	});

	it("da de baja con motivo, deja el saldo igual a la suma y exporta el kardex", async () => {
		const medication = await create({ name: `=Fórmula ${unique()}` });
		await lot(medication.id, { quantity: 5 });
		await lot(medication.id, { number: "B2", quantity: 8 });
		const lotId = (await one(medication)).lots.find((entry) => entry.number === "A1")!.id;
		const requestId = crypto.randomUUID();
		const writeoff = (body: Record<string, unknown>) => call(`/admin/lots/${lotId}/writeoff`, body);
		expect((await writeoff({ requestId, reason: "" })).status).toBe(400);
		const done = await writeoff({ requestId, reason: "Empaque dañado" });
		expect(await done.json()).toMatchObject({ available: 8 });
		expect((await writeoff({ requestId, reason: "Empaque dañado" })).status).toBe(200);
		expect(await errorOf(await writeoff({ requestId: crypto.randomUUID(), reason: "Otra vez" }))).toBe("LOT_EMPTY");

		const movements = await movementsOf(medication.id);
		expect(movements.map((item) => [item.type, item.quantity, item.balance])).toEqual([
			["in", 5, 5],
			["in", 8, 13],
			["writeoff", -5, 8],
		]);
		const kardex = await json<KardexList>(await call(`/admin/medications/${medication.id}/kardex`));
		expect(kardex.items[0]).toMatchObject({
			type: "writeoff",
			lotNumber: "A1",
			quantity: -5,
			balance: 8,
			reference: "Empaque dañado",
			actor: `${admin.firstNames} ${admin.lastNames}`,
		});
		const csv = await call(`/admin/medications/${medication.id}/kardex?format=csv`);
		expect(csv.headers.get("Content-Type")).toContain("text/csv");
		expect(csv.headers.get("Content-Disposition")).toContain("attachment");
		const bytes = await csv.arrayBuffer();
		expect([...new Uint8Array(bytes.slice(0, 3))]).toEqual([0xef, 0xbb, 0xbf]);
		const text = new TextDecoder().decode(bytes);
		expect(text.startsWith("Fecha,")).toBe(true);
		expect(text).toContain("'=Fórmula");
		expect(text.trim().split("\r\n")).toHaveLength(4);
		expect((await call("/admin/medications/no-existe/kardex")).status).toBe(404);
	});
});

describe("permisos", () => {
	it("estudiante y médico reciben 403", async () => {
		for (const { cookie } of [await createStudent(), await createSessionDoctor()]) {
			for (const path of ["/admin/medications", "/admin/medications/x/kardex"]) {
				expect((await apiFetch(path, { cookie })).status).toBe(403);
			}
			for (const path of ["/admin/medications", "/admin/medications/x/lots", "/admin/lots/x/writeoff"]) {
				expect((await apiFetch(path, { method: "POST", cookie, body: {} })).status).toBe(403);
			}
			expect((await apiFetch("/admin/medications/x", { method: "PUT", cookie, body: {} })).status).toBe(403);
		}
	});
});
