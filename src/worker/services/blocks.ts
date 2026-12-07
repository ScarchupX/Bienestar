/** Inserción de bloques generados y cierres vigentes (research R2). */
import type { Slot, SlotClosure } from "@shared/slots";
import { sql } from "drizzle-orm";
import type { Db } from "../db/client";
import type { Statement } from "./db-utils";

export async function loadClosures(db: Db, now: number): Promise<SlotClosure[]> {
	return db.all<SlotClosure>(sql`
		SELECT id, medico_id AS doctorId, starts_at AS startsAt, ends_at AS endsAt
		FROM cierre_horario WHERE reopened_at IS NULL AND ends_at > ${now}`);
}

/**
 * Una sola sentencia con un parámetro JSON (límite de 100 parámetros). `ON CONFLICT DO NOTHING`
 * la hace repetible sin ocultar otros errores.
 */
export function insertSlotsStatement(slots: Slot[]): Statement {
	const rows = slots.map((slot) => ({ id: crypto.randomUUID(), ...slot }));
	return sql`
		INSERT INTO bloque_horario (id, horario_id, medico_id, consultorio_id, starts_at, ends_at, status, cierre_id)
		SELECT value ->> 'id', value ->> 'scheduleId', value ->> 'doctorId', value ->> 'roomId',
			value ->> 'startsAt', value ->> 'endsAt', value ->> 'status', value ->> 'closureId'
		FROM json_each(${JSON.stringify(rows)}) WHERE true
		ON CONFLICT DO NOTHING`;
}
