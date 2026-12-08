/** Consulta de un paciente y sus recetas (contracts/prescriptions.openapi.yaml). */
import { annulmentSchema, complementaryPrescriptionSchema, idParam } from "@shared/schemas/clinical";
import { Hono } from "hono";
import { getDb } from "../db/client";
import type { AppEnv } from "../env";
import { requireClinicalRole } from "../middleware/role";
import { requireSession } from "../middleware/session";
import { getDoctorConsultation } from "../services/consultations";
import { annulPrescription, getDoctorPrescription, issueComplementary } from "../services/prescriptions";
import { validate } from "../validation";

const consultation = requireClinicalRole("doctor", "consultation");
const prescription = requireClinicalRole("doctor", "prescription");

export const doctorPrescriptionRoutes = new Hono<AppEnv>()
	.get("/doctor/consultations/:id", requireSession, consultation, validate("param", idParam), async (c) =>
		c.json(await getDoctorConsultation(getDb(c.env), c.get("auth").user.id, c.req.valid("param").id, Date.now())),
	)
	.post(
		"/doctor/consultations/:id/prescriptions",
		requireSession,
		consultation,
		validate("param", idParam),
		validate("json", complementaryPrescriptionSchema),
		async (c) => {
			const result = await issueComplementary(getDb(c.env), {
				...c.req.valid("json"),
				doctorId: c.get("auth").user.id,
				consultationId: c.req.valid("param").id,
				now: Date.now(),
			});
			return c.json(result.prescription, result.created ? 201 : 200);
		},
	)
	.get("/doctor/prescriptions/:id", requireSession, prescription, validate("param", idParam), async (c) =>
		c.json(await getDoctorPrescription(getDb(c.env), c.get("auth").user.id, c.req.valid("param").id, Date.now())),
	)
	.post(
		"/doctor/prescriptions/:id/annul",
		requireSession,
		prescription,
		validate("param", idParam),
		validate("json", annulmentSchema),
		async (c) =>
			c.json(
				await annulPrescription(getDb(c.env), {
					...c.req.valid("json"),
					doctorId: c.get("auth").user.id,
					id: c.req.valid("param").id,
					now: Date.now(),
				}),
			),
	);
