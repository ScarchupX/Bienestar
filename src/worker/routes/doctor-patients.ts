/** Pacientes del médico y su historial (contracts/clinical-record.openapi.yaml). */
import { antecedentSchema, pageQuery, patientSearchQuery, studentIdParam } from "@shared/schemas/clinical";
import { Hono } from "hono";
import { getDb } from "../db/client";
import type { AppEnv } from "../env";
import { requireClinicalRole } from "../middleware/role";
import { requireSession } from "../middleware/session";
import { updateAntecedents } from "../services/clinical-record";
import { getPatientRecord, searchPatients } from "../services/patients";
import { validate } from "../validation";

const patients = requireClinicalRole("doctor", "patients");
const record = requireClinicalRole("doctor", "record");
const antecedent = requireClinicalRole("doctor", "antecedent");

export const doctorPatientRoutes = new Hono<AppEnv>()
	.get("/doctor/patients", requireSession, patients, validate("query", patientSearchQuery), async (c) =>
		c.json(await searchPatients(getDb(c.env), c.get("auth").user.id, c.req.valid("query").q, Date.now())),
	)
	.get(
		"/doctor/patients/:studentId/record",
		requireSession,
		record,
		validate("param", studentIdParam),
		validate("query", pageQuery),
		async (c) =>
			c.json(
				await getPatientRecord(getDb(c.env), {
					doctorId: c.get("auth").user.id,
					studentId: c.req.valid("param").studentId,
					page: c.req.valid("query").page,
					now: Date.now(),
				}),
			),
	)
	.put(
		"/doctor/patients/:studentId/antecedents",
		requireSession,
		antecedent,
		validate("param", studentIdParam),
		validate("json", antecedentSchema),
		async (c) => {
			const { version, ...fields } = c.req.valid("json");
			return c.json(
				await updateAntecedents(getDb(c.env), {
					doctorId: c.get("auth").user.id,
					studentId: c.req.valid("param").studentId,
					version,
					fields,
					now: Date.now(),
				}),
			);
		},
	);
