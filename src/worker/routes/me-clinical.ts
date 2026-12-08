/** Expediente propio del estudiante: solo lo suyo (FR-030, FR-031, FR-035). */
import { idParam, pageQuery } from "@shared/schemas/clinical";
import { Hono } from "hono";
import { getDb } from "../db/client";
import type { AppEnv } from "../env";
import { requireClinicalRole } from "../middleware/role";
import { requireSession } from "../middleware/session";
import { getRecord, listPrescriptions } from "../services/clinical-record";
import { getMyCertificate } from "../services/consultations";
import { getMyPrescription } from "../services/prescriptions";
import { validate } from "../validation";

const record = requireClinicalRole("student", "record");
const prescription = requireClinicalRole("student", "prescription");
const certificate = requireClinicalRole("student", "certificate");

export const meClinicalRoutes = new Hono<AppEnv>()
	.get("/me/clinical-record", requireSession, record, validate("query", pageQuery), async (c) =>
		c.json(await getRecord(getDb(c.env), c.get("auth").user.id, { page: c.req.valid("query").page, now: Date.now() })),
	)
	.get("/me/prescriptions", requireSession, prescription, async (c) =>
		c.json(await listPrescriptions(getDb(c.env), c.get("auth").user.id, Date.now())),
	)
	.get("/me/prescriptions/:id", requireSession, prescription, validate("param", idParam), async (c) =>
		c.json(await getMyPrescription(getDb(c.env), c.get("auth").user.id, c.req.valid("param").id, Date.now())),
	)
	.get("/me/rest-certificates/:id", requireSession, certificate, validate("param", idParam), async (c) =>
		c.json(await getMyCertificate(getDb(c.env), c.get("auth").user.id, c.req.valid("param").id, Date.now())),
	);
