/** Agenda, espera, llegada e inasistencia del médico (contracts/agenda.openapi.yaml). */
import { limaDateOf } from "@shared/clinical";
import { agendaQuery, idParam } from "@shared/schemas/clinical";
import { Hono } from "hono";
import { getDb } from "../db/client";
import type { AppEnv } from "../env";
import { requireClinicalRole } from "../middleware/role";
import { requireSession } from "../middleware/session";
import { getDay, getWeek, listWaiting } from "../services/agenda";
import { changeAttendance, type AttendanceAction } from "../services/attendance";
import { validate } from "../validation";

// Se aplican ruta por ruta: un `use` con comodín alcanzaría también las de otros archivos.
const doctor = requireClinicalRole("doctor", "appointment");

const ACTIONS: [string, AttendanceAction][] = [
	["arrival", "arrival"],
	["arrival/undo", "undoArrival"],
	["no-show", "noShow"],
	["no-show/undo", "undoNoShow"],
];

export const doctorAgendaRoutes = new Hono<AppEnv>()
	.get("/doctor/agenda", requireSession, doctor, validate("query", agendaQuery), async (c) => {
		const now = Date.now();
		return c.json(await getDay(getDb(c.env), c.get("auth").user.id, c.req.valid("query").date ?? limaDateOf(now), now));
	})
	.get("/doctor/agenda/week", requireSession, doctor, validate("query", agendaQuery), async (c) => {
		const now = Date.now();
		return c.json(await getWeek(getDb(c.env), c.get("auth").user.id, c.req.valid("query").date ?? limaDateOf(now), now));
	})
	.get("/doctor/waiting", requireSession, doctor, async (c) =>
		c.json(await listWaiting(getDb(c.env), c.get("auth").user.id, Date.now())),
	);

for (const [path, kind] of ACTIONS) {
	doctorAgendaRoutes.post(`/doctor/appointments/:id/${path}`, requireSession, doctor, validate("param", idParam), async (c) =>
		c.json(
			await changeAttendance(getDb(c.env), {
				doctorId: c.get("auth").user.id,
				appointmentId: c.req.valid("param").id,
				kind,
				now: Date.now(),
			}),
		),
	);
}
