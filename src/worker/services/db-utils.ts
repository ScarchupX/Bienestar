/** Utilidades de SQL de los servicios de agenda y citas. */
import { SQL, sql } from "drizzle-orm";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";
import type { Db } from "../db/client";

/** SQL escrito a mano o una consulta del constructor de Drizzle. */
export type Statement = SQL | { toSQL(): { sql: string; params: unknown[] } };

const dialect = new SQLiteSyncDialect();

/** Mensaje de un error de D1 junto con sus causas (Drizzle lo envuelve). */
export function errorText(error: unknown): string {
	let text = "";
	for (let current = error as { message?: string; cause?: unknown } | undefined; current; current = current.cause as typeof current) {
		text += `${current.message ?? ""} `;
	}
	return text;
}

/** ¿Falló la guarda de una operación confirmada? */
export function isGuardError(error: unknown): boolean {
	return /CHECK constraint failed:.*(guardia_ok_check|ok\b)/i.test(errorText(error));
}

/** Lista de textos como subconsulta, con un solo parámetro enlazado. */
export function inList(values: readonly string[]): SQL {
	return sql`(SELECT value FROM json_each(${JSON.stringify(values)}))`;
}

/** Aborta el batch completo si `condition` es falsa (research R6). Se vacía al final del batch. */
export function guardStatement(condition: SQL): Statement {
	return sql`INSERT INTO guardia_operacion (ok) SELECT CASE WHEN ${condition} THEN 1 ELSE 0 END`;
}

export function clearGuardStatement(): Statement {
	return sql`DELETE FROM guardia_operacion`;
}

/**
 * Ejecuta las sentencias en un `batch` de D1: se aplica completo o nada (constitución V). El batch de
 * Drizzle no admite SQL sin constructor, por eso se compilan y se usa el de D1.
 */
export async function runStatements(db: Db, statements: Statement[]): Promise<D1Result[]> {
	return db.$client.batch(
		statements.map((statement) => {
			const query = statement instanceof SQL ? dialect.sqlToQuery(statement) : statement.toSQL();
			return db.$client.prepare(query.sql).bind(...query.params);
		}),
	);
}
