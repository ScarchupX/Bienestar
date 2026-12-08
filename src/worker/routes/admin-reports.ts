/** Reportes (CU-16): solo el rol admin (contracts/reports.md). */
import { appointmentReportQuery, reportQuery } from "@shared/schemas/dbu";
import { Hono } from "hono";
import { getDb } from "../db/client";
import type { AppEnv } from "../env";
import { csvResponse } from "../lib/csv-response";
import { requireRole } from "../middleware/role";
import { requireSession } from "../middleware/session";
import { absenceCsv, absenceReport, appointmentCsv, appointmentReport, consumptionCsv, consumptionReport } from "../services/reports";
import { validate } from "../validation";

export const adminReportRoutes = new Hono<AppEnv>()
	.use("/admin/reports/*", requireSession, requireRole("admin"))
	.get("/admin/reports/appointments", validate("query", appointmentReportQuery), async (c) => {
		const query = c.req.valid("query");
		const db = getDb(c.env);
		return query.format ? csvResponse(await appointmentCsv(db, query)) : c.json(await appointmentReport(db, query));
	})
	.get("/admin/reports/absences", validate("query", reportQuery), async (c) => {
		const query = c.req.valid("query");
		const db = getDb(c.env);
		return query.format ? csvResponse(await absenceCsv(db, query, Date.now())) : c.json(await absenceReport(db, query, Date.now()));
	})
	.get("/admin/reports/consumption", validate("query", reportQuery), async (c) => {
		const query = c.req.valid("query");
		const db = getDb(c.env);
		return query.format ? csvResponse(await consumptionCsv(db, query)) : c.json(await consumptionReport(db, query));
	});
