/** Indicadores del día en hora de Lima (CU-16, CU-18; FR-021). */
import type { AdminDashboard } from "@shared/dashboard";
import { addLimaDays, limaToUtc, utcToLimaParts } from "@shared/datetime";
import { sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { countAlerts } from "./pharmacy";

export async function getDashboard(db: Db, now: number): Promise<AdminDashboard> {
	const date = utcToLimaParts(now).date;
	const from = limaToUtc(date);
	const to = limaToUtc(addLimaDays(date, 1));
	const [[row], pharmacyAlerts] = await Promise.all([
		db.all<{ students: number; doctors: number; onShift: number; total: number; attended: number; pending: number }>(sql`
			SELECT
				(SELECT COUNT(*) FROM usuario WHERE role = 'student' AND status = 'active') AS students,
				(SELECT COUNT(*) FROM usuario WHERE role = 'doctor' AND status = 'active') AS doctors,
				(SELECT COUNT(DISTINCT b.medico_id) FROM bloque_horario b JOIN usuario u ON u.id = b.medico_id
					WHERE u.status = 'active' AND b.status = 'open' AND b.retired_at IS NULL
						AND b.starts_at >= ${from} AND b.starts_at < ${to}) AS onShift,
				COUNT(*) AS total,
				COUNT(*) FILTER (WHERE status = 'attended') AS attended,
				COUNT(*) FILTER (WHERE status = 'scheduled') AS pending
			FROM cita WHERE starts_at >= ${from} AND starts_at < ${to} AND status IN ('scheduled', 'attended', 'no_show')`),
		countAlerts(db, now),
	]);
	return {
		students: row!.students,
		doctors: { active: row!.doctors, onShiftToday: row!.onShift },
		today: { total: row!.total, attended: row!.attended, pending: row!.pending },
		pharmacyAlerts,
	};
}
