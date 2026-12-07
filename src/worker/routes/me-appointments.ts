/** Citas del estudiante autenticado (contracts/appointments.openapi.yaml). */
import { bookInput, cancelInput, listAppointmentsQuery, rescheduleInput } from "@shared/schemas/appointments";
import { idSchema } from "@shared/schemas/common";
import { Hono } from "hono";
import { z } from "zod";
import { getDb } from "../db/client";
import type { AppEnv } from "../env";
import { requireRole } from "../middleware/role";
import { requireSession } from "../middleware/session";
import { bookAppointment, cancelAppointment, getDashboard, getMyAppointment, listMyAppointments, rescheduleAppointment } from "../services/appointments";
import { validate } from "../validation";

const idParam = z.object({ id: idSchema });

export const meAppointmentRoutes = new Hono<AppEnv>()
	.use("/me/appointments", requireSession, requireRole("student"))
	.use("/me/dashboard", requireSession, requireRole("student"))
	.use("/me/appointments/*", requireSession, requireRole("student"))
	.get("/me/dashboard", async (c) => c.json(await getDashboard(getDb(c.env), c.get("auth").user.id, Date.now())))
	.get("/me/appointments", validate("query", listAppointmentsQuery), async (c) =>
		c.json(await listMyAppointments(getDb(c.env), { studentId: c.get("auth").user.id, query: c.req.valid("query"), now: Date.now() })),
	)
	.post("/me/appointments", validate("json", bookInput), async (c) => {
		const { appointment, created } = await bookAppointment(getDb(c.env), {
			studentId: c.get("auth").user.id,
			input: c.req.valid("json"),
			now: Date.now(),
		});
		return c.json(appointment, created ? 201 : 200);
	})
	.get("/me/appointments/:id", validate("param", idParam), async (c) =>
		c.json(await getMyAppointment(getDb(c.env), c.get("auth").user.id, c.req.valid("param").id, Date.now())),
	)
	.post("/me/appointments/:id/cancel", validate("param", idParam), validate("json", cancelInput), async (c) =>
		c.json(
			await cancelAppointment(getDb(c.env), {
				studentId: c.get("auth").user.id,
				appointmentId: c.req.valid("param").id,
				input: c.req.valid("json"),
				now: Date.now(),
			}),
		),
	)
	.post("/me/appointments/:id/reschedule", validate("param", idParam), validate("json", rescheduleInput), async (c) =>
		c.json(
			await rescheduleAppointment(getDb(c.env), {
				studentId: c.get("auth").user.id,
				appointmentId: c.req.valid("param").id,
				input: c.req.valid("json"),
				now: Date.now(),
			}),
		),
	);
