/** Farmacia (CU-18): solo el rol admin (contracts/pharmacy.md). */
import { idSchema } from "@shared/schemas/common";
import {
	dispenseInput,
	kardexQuery,
	lotInput,
	medicationInput,
	medicationListQuery,
	medicationUpdateInput,
	prescriptionLookupInput,
	writeoffInput,
} from "@shared/schemas/dbu";
import { Hono } from "hono";
import { z } from "zod";
import { getDb } from "../db/client";
import type { AppEnv } from "../env";
import { csvResponse } from "../lib/csv-response";
import { requireClinicalRole, requireRole } from "../middleware/role";
import { requireSession } from "../middleware/session";
import { dispense, lookupPrescription } from "../services/dispensing";
import { addLot, createMedication, getKardex, getKardexCsv, listMedications, updateMedication, writeOffLot } from "../services/pharmacy";
import { validate } from "../validation";

const idParam = z.object({ id: idSchema });
// Sin `requireRole` previo: el rechazo por rol debe quedar auditado (FR-026).
const prescription = requireClinicalRole("admin", "prescription");

export const adminPharmacyRoutes = new Hono<AppEnv>()
	.use("/admin/medications", requireSession, requireRole("admin"))
	.use("/admin/medications/*", requireSession, requireRole("admin"))
	.use("/admin/lots/*", requireSession, requireRole("admin"))
	.get("/admin/medications", validate("query", medicationListQuery), async (c) => {
		const { q, alert, page } = c.req.valid("query");
		return c.json(await listMedications(getDb(c.env), { q, alert: alert === "true", page, now: Date.now() }));
	})
	.post("/admin/medications", validate("json", medicationInput), async (c) =>
		c.json(await createMedication(getDb(c.env), c.req.valid("json"), Date.now()), 201),
	)
	.put("/admin/medications/:id", validate("param", idParam), validate("json", medicationUpdateInput), async (c) =>
		c.json(await updateMedication(getDb(c.env), c.req.valid("param").id, c.req.valid("json"), Date.now())),
	)
	.post("/admin/medications/:id/lots", validate("param", idParam), validate("json", lotInput), async (c) => {
		const { medication, created } = await addLot(getDb(c.env), {
			medicationId: c.req.valid("param").id,
			input: c.req.valid("json"),
			actorId: c.get("auth").user.id,
			now: Date.now(),
		});
		return c.json(medication, created ? 201 : 200);
	})
	.post("/admin/lots/:id/writeoff", validate("param", idParam), validate("json", writeoffInput), async (c) =>
		c.json(
			await writeOffLot(getDb(c.env), {
				lotId: c.req.valid("param").id,
				input: c.req.valid("json"),
				actorId: c.get("auth").user.id,
				now: Date.now(),
			}),
		),
	)
	.get("/admin/medications/:id/kardex", validate("param", idParam), validate("query", kardexQuery), async (c) => {
		const db = getDb(c.env);
		const { id } = c.req.valid("param");
		const { page, format } = c.req.valid("query");
		if (format === "csv") return csvResponse(await getKardexCsv(db, id, Date.now()));
		return c.json(await getKardex(db, id, page, Date.now()));
	})
	.post("/admin/prescriptions/lookup", requireSession, prescription, validate("json", prescriptionLookupInput), async (c) =>
		c.json(await lookupPrescription(getDb(c.env), { input: c.req.valid("json"), adminId: c.get("auth").user.id, now: Date.now() })),
	)
	.post(
		"/admin/prescriptions/:id/dispense",
		requireSession,
		prescription,
		validate("param", idParam),
		validate("json", dispenseInput),
		async (c) =>
			c.json(
				await dispense(getDb(c.env), {
					id: c.req.valid("param").id,
					input: c.req.valid("json"),
					adminId: c.get("auth").user.id,
					now: Date.now(),
				}),
			),
	);
