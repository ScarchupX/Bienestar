/** Dispensación con dos códigos, sin datos clínicos (FR-019, FR-019a, FR-026; RNF05; research R8). */
import type { Consultation, PrintablePrescription } from "@shared/clinical";
import type { ApiErrorBody } from "@shared/errors";
import type { DispensablePrescription } from "@shared/pharmacy";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { createSessionDoctor, halfHour, insertMedication, waitingPatient } from "./clinical-helpers";
import { insertLot, insertPrescription, movementsOf } from "./dbu-helpers";
import { apiFetch, json } from "./helpers";
import { createAdmin, createStudent, DAY, row } from "./schedule-helpers";

let admin: Awaited<ReturnType<typeof createAdmin>>;
beforeAll(async () => {
	admin = await createAdmin();
});

/** Receta de dos ítems: 10 del primero y 4 del segundo. */
async function issued(stock: [number, number] = [30, 30]) {
	const owner = await waitingPatient();
	const medications = [await insertMedication({ stock: stock[0] }), await insertMedication({ stock: stock[1] })] as const;
	const prescription = await insertPrescription(owner.appointment.id, [
		{ medicationId: medications[0], quantity: 10 },
		{ medicationId: medications[1], quantity: 4 },
	]);
	const keys = { code: prescription.code, studentCode: owner.student.code! };
	return { ...owner, medications, prescription, keys };
}

type Issued = Awaited<ReturnType<typeof issued>>;

const post = (path: string, body: unknown, cookie = admin.cookie) =>
	apiFetch(`/admin/prescriptions/${path}`, { method: "POST", cookie, body });
const lookup = (body: unknown) => post("lookup", body);
const dispense = (item: Issued, items: { position: number; quantity: number }[], requestId: string = crypto.randomUUID()) =>
	post(`${item.prescription.id}/dispense`, { ...item.keys, requestId, items });
const errorOf = async (response: Response) => (await json<ApiErrorBody>(response)).error;
const open = async (item: Issued) => json<DispensablePrescription>(await lookup(item.keys));
const audits = async (actorId: string) =>
	(
		await env.DB.prepare(
			"SELECT action, resource_type AS type FROM auditoria_clinica WHERE actor_id = ? ORDER BY occurred_at, rowid",
		)
			.bind(actorId)
			.all<{ action: string; type: string }>()
	).results;

describe("abrir la receta (FR-019, FR-026)", () => {
	it("muestra estudiante, médico y medicamentos, sin datos clínicos, y queda auditado", async () => {
		const item = await issued([30, 2]);
		const before = (await audits(admin.id)).length;
		const response = await lookup(item.keys);
		expect(response.status).toBe(200);
		const text = await response.text();
		expect(text).not.toMatch(/diagnos|ficticio de|cada 8 h|HC-|dose|frequency|instructions/i);
		expect(JSON.parse(text)).toEqual({
			id: item.prescription.id,
			code: item.prescription.code,
			issuedAt: expect.any(Number) as number,
			annulled: false,
			dispenseStatus: "pending",
			student: { fullName: `${item.student.firstNames} ${item.student.lastNames}`, studentCode: item.student.code },
			doctor: { fullName: `${item.doctor.firstNames} ${item.doctor.lastNames}`, licenseNumber: expect.any(String) as string },
			items: [
				{ position: 1, name: "Medicamento ficticio", presentation: "Tableta 500 mg", prescribed: 10, delivered: 0, pending: 10, available: 30 },
				{ position: 2, name: "Medicamento ficticio", presentation: "Tableta 500 mg", prescribed: 4, delivered: 0, pending: 4, available: 2 },
			],
		});
		expect((await audits(admin.id)).slice(before)).toEqual([{ action: "viewed", type: "prescription" }]);
	});

	it("responde igual si la receta no existe o no es del estudiante, y lo registra", async () => {
		const item = await issued();
		const other = await createStudent();
		const before = (await audits(admin.id)).length;
		const wrongStudent = await lookup({ code: item.keys.code, studentCode: other.code });
		const missing = await lookup({ code: "R-1999-99999", studentCode: item.keys.studentCode });
		expect([wrongStudent.status, missing.status]).toEqual([404, 404]);
		expect(await errorOf(wrongStudent)).toEqual(await errorOf(missing));
		// Conocer el identificador no basta para dispensar.
		const response = await post(`${item.prescription.id}/dispense`, {
			code: item.keys.code,
			studentCode: other.code,
			requestId: crypto.randomUUID(),
			items: [{ position: 1, quantity: 1 }],
		});
		expect(response.status).toBe(404);
		expect((await audits(admin.id)).slice(before).map((entry) => entry.action)).toEqual(["denied", "denied", "denied"]);
	});

	it("estudiante y médico reciben 403 auditado", async () => {
		const item = await issued();
		for (const user of [item.student, item.doctor, await createSessionDoctor()]) {
			expect((await post("lookup", item.keys, user.cookie)).status).toBe(403);
			expect((await post(`${item.prescription.id}/dispense`, {}, user.cookie)).status).toBe(403);
			expect((await audits(user.id)).filter((entry) => entry.action === "denied")).toHaveLength(2);
		}
	});
});

describe("entregar (FR-019)", () => {
	it("parcial y total, primero el lote que vence antes y nunca uno vencido", async () => {
		const item = await issued([0, 30]);
		const [medication] = item.medications;
		const expired = await insertLot(medication, { number: "V", quantity: 50, expiresAt: Date.now() - 1 });
		const later = await insertLot(medication, { number: "T", quantity: 20, expiresAt: Date.now() + 200 * DAY });
		const soon = await insertLot(medication, { number: "P", quantity: 3, expiresAt: Date.now() + 10 * DAY });

		const requestId = crypto.randomUUID();
		const first = await dispense(item, [{ position: 1, quantity: 5 }], requestId);
		expect(first.status).toBe(200);
		expect(await json<DispensablePrescription>(first)).toMatchObject({
			dispenseStatus: "partial",
			items: [{ delivered: 5, pending: 5, available: 18 }, { delivered: 0 }],
		});
		const quantity = async (id: string) => (await row<{ q: number }>("SELECT quantity AS q FROM lote_medicamento WHERE id = ?", id))!.q;
		expect([await quantity(expired), await quantity(soon), await quantity(later)]).toEqual([50, 0, 18]);
		// Repetir el envío no vuelve a descontar.
		expect((await dispense(item, [{ position: 1, quantity: 5 }], requestId)).status).toBe(200);
		expect((await open(item)).items[0]).toMatchObject({ delivered: 5 });

		const rest = await dispense(item, [{ position: 1, quantity: 5 }, { position: 2, quantity: 4 }]);
		expect((await json<DispensablePrescription>(rest)).dispenseStatus).toBe("complete");
		// El saldo son las existencias totales, incluidas las vencidas (50 de arranque más las dos altas directas).
		expect((await movementsOf(medication)).map((m) => [m.quantity, m.balance, m.item_position])).toEqual([
			[-3, 70, 1],
			[-2, 68, 1],
			[-5, 63, 1],
		]);
	});

	it("exceder lo pendiente o el stock no registra nada", async () => {
		const item = await issued([30, 2]);
		const exceeded = await dispense(item, [{ position: 1, quantity: 11 }]);
		expect(await errorOf(exceeded)).toMatchObject({ code: "DISPENSE_EXCEEDS_PENDING", fields: { "items.1": expect.any(String) as string } });
		const short = await dispense(item, [{ position: 1, quantity: 5 }, { position: 2, quantity: 3 }]);
		expect(await errorOf(short)).toMatchObject({ code: "INSUFFICIENT_STOCK", fields: { "items.2": expect.any(String) as string } });
		expect((await dispense(item, [{ position: 9, quantity: 1 }])).status).toBe(409);
		expect(await row("SELECT COUNT(*) AS n FROM dispensacion WHERE receta_id = ?", item.prescription.id)).toEqual({ n: 0 });
	});

	it("dos entregas simultáneas no superan lo recetado ni dejan stock negativo", async () => {
		const item = await issued([10, 30]);
		const results = await Promise.all([dispense(item, [{ position: 1, quantity: 10 }]), dispense(item, [{ position: 1, quantity: 10 }])]);
		expect(results.map((response) => response.status).sort()).toEqual([200, 409]);
		expect(await row("SELECT SUM(quantity) AS q FROM lote_medicamento WHERE medicamento_id = ?", item.medications[0])).toEqual({ q: 0 });
	});

	it("una anulada no se entrega y una con entregas no se anula", async () => {
		const annulled = await issued();
		await env.DB.prepare("UPDATE receta SET annulled_at = ?, annul_reason = 'Anulada de prueba' WHERE id = ?")
			.bind(halfHour(Date.now()), annulled.prescription.id)
			.run();
		expect(await open(annulled)).toMatchObject({ annulled: true });
		expect((await errorOf(await dispense(annulled, [{ position: 1, quantity: 1 }]))).code).toBe("PRESCRIPTION_ANNULLED");

		const item = await issued();
		await dispense(item, [{ position: 1, quantity: 1 }]);
		const annul = await apiFetch(`/doctor/prescriptions/${item.prescription.id}/annul`, {
			cookie: item.doctor.cookie,
			body: { reason: "Intento de anulación ficticio" },
		});
		expect(annul.status).toBe(409);
		expect((await errorOf(annul)).code).toBe("PRESCRIPTION_DISPENSED");

		const mine = await json<PrintablePrescription>(await apiFetch(`/me/prescriptions/${item.prescription.id}`, { cookie: item.student.cookie }));
		expect(mine).toMatchObject({ dispenseStatus: "partial", canAnnul: false });
		const consultation = await row<{ id: string }>("SELECT consulta_id AS id FROM receta WHERE id = ?", item.prescription.id);
		const seen = await json<Consultation>(await apiFetch(`/doctor/consultations/${consultation!.id}`, { cookie: item.doctor.cookie }));
		expect(seen.prescriptions[0]).toMatchObject({ dispenseStatus: "partial", canAnnul: false });
	});
});
