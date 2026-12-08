/** Ficha, borrador, guardado, catálogos y constancia (contracts/consultations.openapi.yaml). */
import { addendumSchema, consultationMessage, consultationSchema, draftInput, idParam, saveGuardInput } from "@shared/schemas/clinical";
import { fieldErrors } from "@shared/schemas/common";
import { Hono } from "hono";
import { getDb } from "../db/client";
import type { AppEnv } from "../env";
import { AppError } from "../errors";
import { requireClinicalRole } from "../middleware/role";
import { requireSession } from "../middleware/session";
import { addAddendum, getClinicalCatalogs, getDoctorCertificate, saveConsultation } from "../services/consultations";
import { getAttentionForm, saveDraft } from "../services/drafts";
import { validate } from "../validation";

const appointment = requireClinicalRole("doctor", "appointment");
const catalog = requireClinicalRole("doctor", "catalog");
const certificate = requireClinicalRole("doctor", "certificate");
const consultation = requireClinicalRole("doctor", "consultation");

export const doctorConsultationRoutes = new Hono<AppEnv>()
	.get("/doctor/clinical-catalogs", requireSession, catalog, async (c) =>
		c.json(await getClinicalCatalogs(getDb(c.env), Date.now())),
	)
	.get("/doctor/appointments/:id/attention", requireSession, appointment, validate("param", idParam), async (c) =>
		c.json(await getAttentionForm(getDb(c.env), c.get("auth").user.id, c.req.valid("param").id, Date.now())),
	)
	.put(
		"/doctor/appointments/:id/draft",
		requireSession,
		appointment,
		validate("param", idParam),
		validate("json", draftInput),
		async (c) =>
			c.json(
				await saveDraft(getDb(c.env), {
					...c.req.valid("json"),
					doctorId: c.get("auth").user.id,
					appointmentId: c.req.valid("param").id,
					now: Date.now(),
				}),
			),
	)
	.post("/doctor/appointments/:id/consultation", requireSession, appointment, validate("param", idParam), async (c) => {
		// A mano y no con `validate`: el mensaje general depende de qué campos faltan (FR-015).
		const body: unknown = (await c.req.json().catch(() => null)) ?? {};
		const input = consultationSchema.safeParse(body);
		const guard = saveGuardInput.safeParse(body);
		if (!input.success || !guard.success) {
			const fields = { ...(guard.error && fieldErrors(guard.error)), ...(input.error && fieldErrors(input.error)) };
			const message = consultationMessage(fields);
			throw new AppError("VALIDATION_ERROR", { fields, ...(message && { message }) });
		}
		const saved = await saveConsultation(getDb(c.env), {
			...guard.data,
			input: input.data,
			doctorId: c.get("auth").user.id,
			appointmentId: c.req.valid("param").id,
			now: Date.now(),
		});
		return c.json(saved, 201);
	})
	.post(
		"/doctor/consultations/:id/addenda",
		requireSession,
		consultation,
		validate("param", idParam),
		validate("json", addendumSchema),
		async (c) =>
			c.json(
				await addAddendum(getDb(c.env), {
					...c.req.valid("json"),
					doctorId: c.get("auth").user.id,
					consultationId: c.req.valid("param").id,
					now: Date.now(),
				}),
				201,
			),
	)
	.get("/doctor/rest-certificates/:id", requireSession, certificate, validate("param", idParam), async (c) =>
		c.json(await getDoctorCertificate(getDb(c.env), c.get("auth").user.id, c.req.valid("param").id, Date.now())),
	);
