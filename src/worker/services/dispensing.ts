/** Entrega de recetas en la farmacia (CU-17, CU-18; FR-019, FR-019a, FR-026; research R8). */
import { dispenseStatusOf } from "@shared/clinical";
import type { DispensablePrescription } from "@shared/pharmacy";
import type { DispenseInput, PrescriptionLookupInput } from "@shared/schemas/dbu";
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { recordAudit } from "./clinical-audit";
import { clearGuardStatement, errorText, guardStatement, inList, isGuardError, runStatements } from "./db-utils";
import { availableSql } from "./pharmacy";

/** Unidades ya entregadas de un ítem: la suma de sus movimientos. */
export function deliveredSql(prescriptionId: SQL, position: SQL): SQL {
	return sql`(SELECT COALESCE(-SUM(v.quantity), 0) FROM movimiento_inventario v
		JOIN dispensacion x ON x.id = v.dispensacion_id
		WHERE x.receta_id = ${prescriptionId} AND v.item_position = ${position})`;
}

type Item = DispensablePrescription["items"][number] & { medicationId: string };

interface Found extends Omit<DispensablePrescription, "annulled" | "dispenseStatus" | "student" | "doctor" | "items"> {
	annulledAt: number | null;
	studentId: string;
	studentName: string;
	studentCode: string;
	doctorName: string;
	licenseNumber: string;
}

/**
 * La receta solo se abre con su código y el del estudiante. Si no coinciden responde igual exista o no;
 * el intento queda registrado.
 */
async function findPrescription(db: Db, keys: PrescriptionLookupInput, adminId: string, now: number, id?: string) {
	const [found] = await db.all<Found>(sql`
		SELECT r.id AS id, r.code AS code, r.issued_at AS issuedAt, r.annulled_at AS annulledAt, r.estudiante_id AS studentId,
			s.first_names || ' ' || s.last_names AS studentName, e.student_code AS studentCode,
			d.first_names || ' ' || d.last_names AS doctorName, m.cmp AS licenseNumber
		FROM receta r
		JOIN estudiante e ON e.usuario_id = r.estudiante_id
		JOIN usuario s ON s.id = r.estudiante_id
		JOIN usuario d ON d.id = r.medico_id
		JOIN medico m ON m.usuario_id = r.medico_id
		WHERE r.code = ${keys.code.toUpperCase()} AND e.student_code = ${keys.studentCode}`);
	if (!found || (id !== undefined && found.id !== id)) {
		await recordAudit(db, { actorId: adminId, action: "denied", resourceType: "prescription", resourceId: id, now });
		throw new AppError("PRESCRIPTION_NOT_FOUND");
	}
	return found;
}

async function loadItems(db: Db, prescriptionId: string, now: number): Promise<Item[]> {
	const rows = await db.all<Omit<Item, "pending">>(sql`
		SELECT d.position AS position, d.medicamento_id AS medicationId, d.medication_name AS name, d.presentation AS presentation,
			d.quantity AS prescribed, ${deliveredSql(sql`d.receta_id`, sql`d.position`)} AS delivered,
			${availableSql(sql`d.medicamento_id`, now)} AS available
		FROM detalle_receta d WHERE d.receta_id = ${prescriptionId} ORDER BY d.position`);
	return rows.map((row) => ({ ...row, pending: row.prescribed - row.delivered }));
}

/** Respuesta de la receta; cada apertura queda registrada (FR-026). */
async function toView(db: Db, found: Found, adminId: string, now: number): Promise<DispensablePrescription> {
	await recordAudit(db, {
		actorId: adminId,
		action: "viewed",
		resourceType: "prescription",
		resourceId: found.id,
		studentId: found.studentId,
		now,
	});
	const items = await loadItems(db, found.id, now);
	return {
		id: found.id,
		code: found.code,
		issuedAt: found.issuedAt,
		annulled: found.annulledAt !== null,
		dispenseStatus: dispenseStatusOf(items.map((item) => ({ quantity: item.prescribed, delivered: item.delivered }))),
		student: { fullName: found.studentName, studentCode: found.studentCode },
		doctor: { fullName: found.doctorName, licenseNumber: found.licenseNumber },
		items: items.map((item) => ({
			position: item.position,
			name: item.name,
			presentation: item.presentation,
			prescribed: item.prescribed,
			delivered: item.delivered,
			pending: item.pending,
			available: item.available,
		})),
	};
}

export async function lookupPrescription(
	db: Db,
	{ input, adminId, now }: { input: PrescriptionLookupInput; adminId: string; now: number },
): Promise<DispensablePrescription> {
	return toView(db, await findPrescription(db, input, adminId, now), adminId, now);
}

/** Ítems pedidos que exceden lo pendiente o el stock. Dos ítems del mismo medicamento comparten stock. */
async function assertDeliverable(db: Db, id: string, requested: DispenseInput["items"], now: number): Promise<Item[]> {
	const [receta] = await db.all<{ annulledAt: number | null }>(sql`SELECT annulled_at AS annulledAt FROM receta WHERE id = ${id}`);
	if (receta?.annulledAt !== null) throw new AppError("PRESCRIPTION_ANNULLED");
	const items = await loadItems(db, id, now);
	const exceeded: Record<string, string> = {};
	const short: Record<string, string> = {};
	const used = new Map<string, number>();
	for (const { position, quantity } of requested) {
		const item = items.find((entry) => entry.position === position);
		if (!item || quantity > item.pending) {
			exceeded[`items.${position}`] = `Solo quedan ${item?.pending ?? 0} pendientes.`;
			continue;
		}
		const available = item.available - (used.get(item.medicationId) ?? 0);
		if (quantity > available) short[`items.${position}`] = `Solo hay ${available} disponibles.`;
		used.set(item.medicationId, (used.get(item.medicationId) ?? 0) + quantity);
	}
	if (Object.keys(exceeded).length > 0) throw new AppError("DISPENSE_EXCEEDS_PENDING", { fields: exceeded });
	if (Object.keys(short).length > 0) throw new AppError("INSUFFICIENT_STOCK", { fields: short });
	return items;
}

interface Allocation {
	position: number;
	medicationId: string;
	lotId: string;
	quantity: number;
}

/** Reparte cada ítem entre los lotes vigentes, primero el que vence antes. */
async function allocate(db: Db, items: Item[], requested: DispenseInput["items"], now: number): Promise<Allocation[]> {
	const medicationIds = items.map((item) => item.medicationId);
	const lots = await db.all<{ id: string; medicationId: string; quantity: number }>(sql`
		SELECT id, medicamento_id AS medicationId, quantity FROM lote_medicamento
		WHERE medicamento_id IN ${inList(medicationIds)} AND quantity > 0 AND expires_at > ${now}
		ORDER BY expires_at, number`);
	const allocations: Allocation[] = [];
	for (const { position, quantity } of requested) {
		const { medicationId } = items.find((item) => item.position === position)!;
		let remaining = quantity;
		for (const lot of lots) {
			const taken = lot.medicationId === medicationId ? Math.min(lot.quantity, remaining) : 0;
			if (taken === 0) continue;
			allocations.push({ position, medicationId, lotId: lot.id, quantity: taken });
			lot.quantity -= taken;
			remaining -= taken;
		}
	}
	return allocations;
}

/** Entrega todo o nada, en sentencias de conjunto con guardas contra entregas simultáneas. */
export async function dispense(
	db: Db,
	{ id, input, adminId, now }: { id: string; input: DispenseInput; adminId: string; now: number },
): Promise<DispensablePrescription> {
	const found = await findPrescription(db, input, adminId, now, id);
	const repeated = async () =>
		(await db.all(sql`SELECT 1 AS n FROM dispensacion WHERE request_id = ${input.requestId} AND receta_id = ${id}`)).length > 0;
	if (await repeated()) return toView(db, found, adminId, now);
	const items = await assertDeliverable(db, id, input.items, now);
	const allocations = JSON.stringify(await allocate(db, items, input.items, now));

	const rows = sql`json_each(${allocations})`;
	const dispensationId = crypto.randomUUID();
	try {
		await runStatements(db, [
			guardStatement(sql`EXISTS (SELECT 1 FROM receta WHERE id = ${id} AND annulled_at IS NULL)
				AND NOT EXISTS (SELECT 1 FROM ${rows} j LEFT JOIN lote_medicamento l ON l.id = j.value ->> '$.lotId'
					WHERE l.id IS NULL OR l.expires_at <= ${now}
						OR l.quantity < (SELECT SUM(k.value ->> '$.quantity') FROM ${rows} k WHERE k.value ->> '$.lotId' = l.id))`),
			sql`INSERT INTO dispensacion (id, receta_id, request_id, actor_id, created_at)
				VALUES (${dispensationId}, ${id}, ${input.requestId}, ${adminId}, ${now})`,
			// El saldo de cada movimiento descuenta los anteriores de la misma entrega; va antes de tocar los lotes.
			sql`INSERT INTO movimiento_inventario
					(id, medicamento_id, lote_id, type, quantity, balance, dispensacion_id, item_position, actor_id, created_at)
				SELECT lower(hex(randomblob(16))), j.value ->> '$.medicationId', j.value ->> '$.lotId', 'dispense',
					-(j.value ->> '$.quantity'),
					(SELECT SUM(l.quantity) FROM lote_medicamento l WHERE l.medicamento_id = j.value ->> '$.medicationId')
						- (SELECT SUM(k.value ->> '$.quantity') FROM ${rows} k
							WHERE k.value ->> '$.medicationId' = j.value ->> '$.medicationId' AND k.key <= j.key),
					${dispensationId}, j.value ->> '$.position', ${adminId}, ${now}
				FROM ${rows} j ORDER BY j.key`,
			sql`UPDATE lote_medicamento SET quantity = quantity
					- (SELECT SUM(k.value ->> '$.quantity') FROM ${rows} k WHERE k.value ->> '$.lotId' = lote_medicamento.id)
				WHERE id IN (SELECT k.value ->> '$.lotId' FROM ${rows} k)`,
			guardStatement(sql`NOT EXISTS (SELECT 1 FROM detalle_receta d WHERE d.receta_id = ${id}
				AND ${deliveredSql(sql`d.receta_id`, sql`d.position`)} > d.quantity)`),
			clearGuardStatement(),
		]);
	} catch (error) {
		if (await repeated()) return toView(db, found, adminId, now);
		// Otra entrega o anulación se adelantó: se explica con el estado actual.
		if (isGuardError(error) || /CHECK constraint failed/.test(errorText(error))) {
			await assertDeliverable(db, id, input.items, now);
		}
		throw error;
	}
	return toView(db, found, adminId, now);
}
