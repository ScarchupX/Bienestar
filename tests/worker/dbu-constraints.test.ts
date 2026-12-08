/** La base refuerza las reglas de la feature 004 (specs/004-dbu-management/data-model.md). */
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import migration from "../../migrations/0007_dbu_constraints.sql?raw";
import { appointmentAt, createSessionDoctor, halfHour, insertConsultation, insertMedication, type SessionDoctor } from "./clinical-helpers";
import { createStudent, insertPenalty, row } from "./schedule-helpers";

const run = (query: string, ...params: unknown[]) => env.DB.prepare(query).bind(...params).run();
const id = () => crypto.randomUUID();

let doctor: SessionDoctor;
let student: Awaited<ReturnType<typeof createStudent>>;
let appointmentId: string;
let medicationId: string;

beforeAll(async () => {
	doctor = await createSessionDoctor();
	student = await createStudent();
	appointmentId = (await appointmentAt(doctor, student.id, halfHour(Date.now()))).id;
	medicationId = await insertMedication({ stock: 0 });
});

describe("penalidad", () => {
	it("no admite DELETE", async () => {
		await insertPenalty(student.id);
		await expect(run("DELETE FROM penalidad")).rejects.toThrow(/no se elimina/);
	});

	it("los campos de revocación van juntos, son obligatorios si está revocada y el motivo tiene 10–500", async () => {
		const penalty = await insertPenalty(student.id);
		const revoke = (reason: string | null, by: string | null = doctor.id) =>
			run("UPDATE penalidad SET status = 'revoked', revoked_at = 1, revoked_by = ?, revoke_reason = ? WHERE id = ?", by, reason, penalty);
		await expect(run("UPDATE penalidad SET status = 'revoked' WHERE id = ?", penalty)).rejects.toThrow(/revocación/);
		await expect(run("UPDATE penalidad SET revoked_at = 1 WHERE id = ?", penalty)).rejects.toThrow(/revocación/);
		await expect(revoke("Sustento válido", null)).rejects.toThrow(/revocación/);
		await expect(revoke("corto")).rejects.toThrow(/revocación/);
		await expect(revoke("x".repeat(501))).rejects.toThrow(/revocación/);
		await revoke("Sustento médico presentado");
		await expect(
			run(
				"INSERT INTO penalidad (id, estudiante_id, reason, status, days, starts_at, ends_at, created_at) VALUES (?, ?, 'x', 'revoked', 30, 1, 2, 1)",
				id(),
				student.id,
			),
		).rejects.toThrow(/revocación/);
	});
});

describe("inasistencia y corte", () => {
	const absence = (cita: string, origin: string, state: string, cycle = "2026-2") =>
		run(
			"INSERT INTO inasistencia (cita_id, estudiante_id, cycle, origin, state, marked_at) VALUES (?, ?, ?, ?, ?, 1)",
			cita,
			student.id,
			cycle,
			origin,
			state,
		);

	it("valida origen, estado y ciclo, y no admite DELETE", async () => {
		await expect(absence(appointmentId, "otro", "pending")).rejects.toThrow(/CHECK/);
		await expect(absence(appointmentId, "doctor", "otro")).rejects.toThrow(/CHECK/);
		await expect(absence(appointmentId, "doctor", "pending", "2026-II")).rejects.toThrow(/CHECK/);
		await absence(appointmentId, "doctor", "countable");
		await expect(run("DELETE FROM inasistencia")).rejects.toThrow(/no se elimina/);
	});

	it("control_inasistencia tiene una sola fila", async () => {
		const control = await row<{ n: number; id: number; enabled_at: number }>(
			"SELECT COUNT(*) AS n, MAX(id) AS id, MAX(enabled_at) AS enabled_at FROM control_inasistencia",
		);
		expect(control).toMatchObject({ n: 1, id: 1 });
		expect(control!.enabled_at).toBeGreaterThan(0);
		await expect(run("INSERT INTO control_inasistencia (id, enabled_at) VALUES (2, 1)")).rejects.toThrow(/CHECK/);
	});
});

describe("inventario", () => {
	const lot = (lotId: string, number: string, quantity: number) =>
		run(
			"INSERT INTO lote_medicamento (id, medicamento_id, number, quantity, expires_at, created_at) VALUES (?, ?, ?, ?, 1, 1)",
			lotId,
			medicationId,
			number,
			quantity,
		);
	const movement = (type: string, quantity: number, extra: { balance?: number; reason?: string | null; requestId?: string | null } = {}) =>
		run(
			`INSERT INTO movimiento_inventario (id, medicamento_id, lote_id, type, quantity, balance, reason, request_id, created_at)
			 VALUES (?, ?, 'lote-a', ?, ?, ?, ?, ?, 1)`,
			id(),
			medicationId,
			type,
			quantity,
			extra.balance ?? 0,
			extra.reason ?? null,
			extra.requestId ?? null,
		);

	it("lote sin existencias negativas y número único por medicamento", async () => {
		await lot("lote-a", "A", 5);
		await expect(lot(id(), "A", 5)).rejects.toThrow(/UNIQUE/);
		await expect(lot(id(), "B", -1)).rejects.toThrow(/CHECK/);
	});

	it("movimientos con signo según el tipo, saldo no negativo, motivo en las bajas y request_id único", async () => {
		await expect(movement("in", -1)).rejects.toThrow(/CHECK/);
		await expect(movement("writeoff", 1, { reason: "x" })).rejects.toThrow(/CHECK/);
		await expect(movement("writeoff", -1)).rejects.toThrow(/CHECK/);
		await expect(movement("in", 1, { balance: -1 })).rejects.toThrow(/CHECK/);
		// Una dispensación sin su ítem no es válida.
		await expect(movement("dispense", -1)).rejects.toThrow(/CHECK/);
		await movement("in", 1, { requestId: "req-1" });
		await expect(movement("in", 1, { requestId: "req-1" })).rejects.toThrow(/UNIQUE/);
		await movement("in", 1);
		await movement("in", 1);
	});

	it("movimientos y dispensaciones no se editan ni borran, y una receta entregada no se anula", async () => {
		const consultation = await insertConsultation(appointmentId);
		await run(
			"INSERT INTO receta (id, code, consulta_id, estudiante_id, medico_id, kind, issued_at) VALUES ('rec-x', 'rec-x', ?, ?, ?, 'primary', 1)",
			consultation,
			student.id,
			doctor.id,
		);
		await run("INSERT INTO dispensacion (id, receta_id, request_id, actor_id, created_at) VALUES ('dis-x', 'rec-x', 'req-d', ?, 1)", doctor.id);
		for (const query of ["UPDATE movimiento_inventario SET quantity = 9", "DELETE FROM movimiento_inventario"]) {
			await expect(run(query)).rejects.toThrow(/solo inserción/);
		}
		for (const query of ["UPDATE dispensacion SET created_at = 9", "DELETE FROM dispensacion"]) {
			await expect(run(query)).rejects.toThrow(/solo inserción/);
		}
		await expect(run("UPDATE receta SET annulled_at = 2, annul_reason = 'Motivo de anulación' WHERE id = 'rec-x'")).rejects.toThrow(
			/PRESCRIPTION_DISPENSED/,
		);
	});

	it("la carga inicial crea un lote y un ingreso sin autor por cada medicamento con stock, sin duplicar", async () => {
		// Un medicamento anterior a la feature 004: existencias en las columnas antiguas y sin lotes.
		const withStock = await insertMedication({ stock: 0 });
		await run("UPDATE medicamento SET stock = 40, lot = 'L-1', expires_at = 1 WHERE id = ?", withStock);
		const load = migration.split("--> statement-breakpoint").filter((part) => part.includes("-- [carga]"));
		expect(load.length).toBeGreaterThanOrEqual(3);
		for (let round = 0; round < 2; round += 1) {
			for (const statement of load) await run(statement);
		}
		const totals = await row<{ lots: number; quantity: number; moves: number; balance: number; actor: string | null }>(
			`SELECT (SELECT COUNT(*) FROM lote_medicamento WHERE medicamento_id = ?1) AS lots,
				(SELECT SUM(quantity) FROM lote_medicamento WHERE medicamento_id = ?1) AS quantity,
				(SELECT COUNT(*) FROM movimiento_inventario WHERE medicamento_id = ?1 AND type = 'in') AS moves,
				(SELECT balance FROM movimiento_inventario WHERE medicamento_id = ?1) AS balance,
				(SELECT actor_id FROM movimiento_inventario WHERE medicamento_id = ?1) AS actor`,
			withStock,
		);
		expect(totals).toEqual({ lots: 1, quantity: 40, moves: 1, balance: 40, actor: null });
	});
});
