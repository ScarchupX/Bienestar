import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";

export type Db = DrizzleD1Database<typeof schema> & { $client: D1Database };

/** Cliente Drizzle sobre el binding D1 `DB` (research R9). */
export function getDb(env: { DB: D1Database }): Db {
	return drizzle(env.DB, { schema });
}

/**
 * Ejecuta varias sentencias de forma atómica: D1 no tiene transacciones interactivas, pero un
 * `batch` se aplica completo o no se aplica (constitución V).
 */
export async function runBatch(db: Db, statements: BatchItem<"sqlite">[]): Promise<void> {
	if (statements.length === 0) return;
	const [first, ...rest] = statements;
	await db.batch([first!, ...rest]);
}
