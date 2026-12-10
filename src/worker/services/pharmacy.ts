/** Inventario de la farmacia (CU-18; FR-015 a FR-018, FR-020; research R7). */
import { toCsv } from "@shared/csv";
import { addLimaDays, formatDateTime, limaToUtc } from "@shared/datetime";
import { hasAlert, lotFlags, MOVEMENT_LABELS, type KardexEntry, type KardexList, type Lot, type MedicationStock } from "@shared/pharmacy";
import type { LotInput, MedicationInput, MedicationUpdateInput, WriteoffInput } from "@shared/schemas/dbu";
import { normalizeSearchTerm } from "@shared/search";
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { clearGuardStatement, errorText, guardStatement, isGuardError, runStatements } from "./db-utils";
import { PAGE_SIZE, pageMeta } from "./users";

/** Disponible: existencias de los lotes no vencidos del medicamento. */
export function availableSql(medicationId: SQL, now: number): SQL {
	return sql`(SELECT COALESCE(SUM(l.quantity), 0) FROM lote_medicamento l WHERE l.medicamento_id = ${medicationId} AND l.expires_at > ${now})`;
}

/** Tiene existencias y todas están vencidas: no puede recetarse (FR-019b). */
export function allExpiredSql(medicationId: SQL, now: number): SQL {
	return sql`(EXISTS (SELECT 1 FROM lote_medicamento l WHERE l.medicamento_id = ${medicationId} AND l.quantity > 0)
		AND NOT EXISTS (SELECT 1 FROM lote_medicamento l WHERE l.medicamento_id = ${medicationId} AND l.quantity > 0 AND l.expires_at > ${now}))`;
}

type Header = Pick<MedicationStock, "id" | "code" | "name" | "presentation" | "minStock" | "version">;

async function loadMedications(db: Db, now: number, condition: SQL = sql`1 = 1`): Promise<MedicationStock[]> {
	const headers = await db.all<Header>(sql`
		SELECT m.id AS id, m.code AS code, m.name AS name, m.presentation AS presentation, m.min_stock AS minStock, m.version AS version
		FROM medicamento m WHERE ${condition} ORDER BY m.name, m.presentation`);
	const lots = await db.all<Pick<Lot, "id" | "number" | "quantity" | "expiresAt"> & { medicationId: string }>(sql`
		SELECT l.medicamento_id AS medicationId, l.id AS id, l.number AS number, l.quantity AS quantity, l.expires_at AS expiresAt
		FROM lote_medicamento l JOIN medicamento m ON m.id = l.medicamento_id
		WHERE ${condition} ORDER BY l.expires_at, l.number`);
	return headers.map((header) => {
		const own = lots.filter((lot) => lot.medicationId === header.id).map(({ id, number, quantity, expiresAt }) => ({
			id,
			number,
			quantity,
			expiresAt,
			...lotFlags(quantity, expiresAt, now),
		}));
		const available = own.reduce((total, lot) => total + (lot.expired ? 0 : lot.quantity), 0);
		return { ...header, available, lowStock: available <= header.minStock, lots: own };
	});
}

// shortcut: se filtra y pagina en memoria (catálogo de decenas de filas); pasar a SQL si crece a cientos.
export async function listMedications(
	db: Db,
	{ q, alert, page, now }: { q?: string; alert?: boolean; page: number; now: number },
): Promise<{ items: MedicationStock[]; meta: ReturnType<typeof pageMeta> }> {
	const term = normalizeSearchTerm(q ?? "");
	const found = (await loadMedications(db, now)).filter(
		(item) => (!term || normalizeSearchTerm(`${item.code} ${item.name}`).includes(term)) && (!alert || hasAlert(item)),
	);
	return { items: found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), meta: pageMeta(page, found.length) };
}

/** Cuántos medicamentos tienen alguna alerta (FR-021). */
export async function countAlerts(db: Db, now: number): Promise<number> {
	return (await loadMedications(db, now)).filter(hasAlert).length;
}

async function getMedication(db: Db, id: string, now: number): Promise<MedicationStock> {
	const [medication] = await loadMedications(db, now, sql`m.id = ${id}`);
	if (!medication) throw new AppError("NOT_FOUND");
	return medication;
}

const codeTaken = (error: unknown) => /UNIQUE constraint failed: medicamento\.code/.test(errorText(error));

export async function createMedication(db: Db, input: MedicationInput, now: number): Promise<MedicationStock> {
	const id = `med-${crypto.randomUUID()}`;
	try {
		// shortcut: `stock`, `lot` y `expires_at` quedan sin uso (research R7); retirarlas en una migración de limpieza.
		await db.run(sql`INSERT INTO medicamento (id, code, name, presentation, stock, min_stock, lot, expires_at)
			VALUES (${id}, ${input.code}, ${input.name}, ${input.presentation}, 0, ${input.minStock}, '', 0)`);
	} catch (error) {
		throw codeTaken(error) ? new AppError("MEDICATION_CODE_TAKEN") : error;
	}
	return getMedication(db, id, now);
}

export async function updateMedication(db: Db, id: string, input: MedicationUpdateInput, now: number): Promise<MedicationStock> {
	let changes = 0;
	try {
		const result = await db.run(sql`UPDATE medicamento SET code = ${input.code}, name = ${input.name},
				presentation = ${input.presentation}, min_stock = ${input.minStock}, version = version + 1
			WHERE id = ${id} AND version = ${input.version}`);
		changes = result.meta.changes;
	} catch (error) {
		throw codeTaken(error) ? new AppError("MEDICATION_CODE_TAKEN") : error;
	}
	const current = await getMedication(db, id, now);
	if (!changes) throw new AppError("MEDICATION_CHANGED");
	return current;
}

/** Medicamento del movimiento ya registrado con ese `requestId` (reintento). */
async function movedBy(db: Db, requestId: string): Promise<string | undefined> {
	const [row] = await db.all<{ id: string }>(sql`SELECT medicamento_id AS id FROM movimiento_inventario WHERE request_id = ${requestId}`);
	return row?.id;
}

const totalStock = (medicationId: SQL | string) =>
	sql`(SELECT COALESCE(SUM(quantity), 0) FROM lote_medicamento WHERE medicamento_id = ${medicationId})`;

export async function addLot(
	db: Db,
	{ medicationId, input, actorId, now }: { medicationId: string; input: LotInput; actorId: string; now: number },
): Promise<{ medication: MedicationStock; created: boolean }> {
	await getMedication(db, medicationId, now);
	const repeated = async () =>
		(await movedBy(db, input.requestId)) === medicationId
			? { medication: await getMedication(db, medicationId, now), created: false }
			: undefined;
	const previous = await repeated();
	if (previous) return previous;
	const expiresAt = limaToUtc(addLimaDays(input.expiresOn, 1));
	const sameLot = sql`medicamento_id = ${medicationId} AND number = ${input.number}`;
	try {
		await runStatements(db, [
			guardStatement(sql`NOT EXISTS (SELECT 1 FROM lote_medicamento WHERE ${sameLot} AND expires_at <> ${expiresAt})`),
			sql`INSERT INTO lote_medicamento (id, medicamento_id, number, quantity, expires_at, created_at)
				VALUES (${`lot-${crypto.randomUUID()}`}, ${medicationId}, ${input.number}, ${input.quantity}, ${expiresAt}, ${now})
				ON CONFLICT (medicamento_id, number) DO UPDATE SET quantity = quantity + excluded.quantity`,
			sql`INSERT INTO movimiento_inventario (id, medicamento_id, lote_id, type, quantity, balance, request_id, actor_id, created_at)
				SELECT ${crypto.randomUUID()}, ${medicationId}, id, 'in', ${input.quantity}, ${totalStock(medicationId)},
					${input.requestId}, ${actorId}, ${now}
				FROM lote_medicamento WHERE ${sameLot}`,
			clearGuardStatement(),
		]);
	} catch (error) {
		const raced = await repeated();
		if (raced) return raced;
		throw isGuardError(error) ? new AppError("LOT_EXPIRY_MISMATCH") : error;
	}
	return { medication: await getMedication(db, medicationId, now), created: true };
}

/** Da de baja todas las existencias del lote, con su motivo en el kardex. */
export async function writeOffLot(
	db: Db,
	{ lotId, input, actorId, now }: { lotId: string; input: WriteoffInput; actorId: string; now: number },
): Promise<MedicationStock> {
	const [lot] = await db.all<{ medicationId: string }>(sql`SELECT medicamento_id AS medicationId FROM lote_medicamento WHERE id = ${lotId}`);
	if (!lot) throw new AppError("NOT_FOUND");
	if (await movedBy(db, input.requestId)) return getMedication(db, lot.medicationId, now);
	const [movement] = await runStatements(db, [
		sql`INSERT INTO movimiento_inventario (id, medicamento_id, lote_id, type, quantity, balance, reason, request_id, actor_id, created_at)
			SELECT ${crypto.randomUUID()}, l.medicamento_id, l.id, 'writeoff', -l.quantity,
				${totalStock(sql`l.medicamento_id`)} - l.quantity, ${input.reason}, ${input.requestId}, ${actorId}, ${now}
			FROM lote_medicamento l WHERE l.id = ${lotId} AND l.quantity > 0`,
		sql`UPDATE lote_medicamento SET quantity = 0
			WHERE id = ${lotId} AND EXISTS (SELECT 1 FROM movimiento_inventario WHERE request_id = ${input.requestId} AND lote_id = ${lotId})`,
	]);
	if (!movement?.meta.changes) throw new AppError("LOT_EMPTY");
	return getMedication(db, lot.medicationId, now);
}

/** Movimientos del más reciente al más antiguo; `page` omitida = todos (CSV). */
async function movements(db: Db, medicationId: string, page?: number): Promise<KardexEntry[]> {
	const paging = page === undefined ? sql`` : sql`LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`;
	return db.all<KardexEntry>(sql`
		SELECT m.created_at AS createdAt, m.type AS type, l.number AS lotNumber, m.quantity AS quantity, m.balance AS balance,
			CASE WHEN m.actor_id IS NULL THEN 'Carga inicial' ELSE COALESCE(r.code, m.reason) END AS reference,
			u.first_names || ' ' || u.last_names AS actor
		FROM movimiento_inventario m
		JOIN lote_medicamento l ON l.id = m.lote_id
		LEFT JOIN dispensacion d ON d.id = m.dispensacion_id
		LEFT JOIN receta r ON r.id = d.receta_id
		LEFT JOIN usuario u ON u.id = m.actor_id
		WHERE m.medicamento_id = ${medicationId}
		ORDER BY m.created_at DESC, m.rowid DESC ${paging}`);
}

export async function getKardex(db: Db, medicationId: string, page: number, now: number): Promise<KardexList> {
	await getMedication(db, medicationId, now);
	const [count] = await db.all<{ total: number }>(
		sql`SELECT COUNT(*) AS total FROM movimiento_inventario WHERE medicamento_id = ${medicationId}`,
	);
	return { items: await movements(db, medicationId, page), meta: pageMeta(page, count?.total ?? 0) };
}

/** Kardex completo en CSV, sin datos del estudiante: la referencia es la receta o el motivo. */
export async function getKardexCsv(db: Db, medicationId: string, now: number): Promise<{ filename: string; body: string }> {
	const medication = await getMedication(db, medicationId, now);
	const rows = await movements(db, medicationId);
	return {
		filename: `kardex-${medication.code.replace(/[^\w-]/g, "_")}.csv`,
		body: toCsv([
			["Fecha", "Medicamento", "Tipo", "Lote", "Cantidad", "Saldo", "Referencia", "Autor"],
			...rows.map((row) => [
				formatDateTime(row.createdAt),
				medication.name,
				MOVEMENT_LABELS[row.type],
				row.lotNumber,
				row.quantity,
				row.balance,
				row.reference,
				row.actor ?? "Sistema",
			]),
		]),
	};
}
