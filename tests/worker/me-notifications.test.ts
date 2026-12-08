/** Bandeja de notificaciones propia (contracts/notifications.md; FR-012). */
import { formatDate, formatTime } from "@shared/datetime";
import type { NotificationList } from "@shared/notifications";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { appointmentAt, createSessionDoctor, halfHour } from "./clinical-helpers";
import { apiFetch, json } from "./helpers";
import { createStudent, DAY, row } from "./schedule-helpers";

type Student = Awaited<ReturnType<typeof createStudent>>;

const list = async (student: Student, query = "") =>
	json<NotificationList>(await apiFetch(`/me/notifications${query}`, { cookie: student.cookie }));

const post = (student: Student, path: string) => apiFetch(`/me/notifications/${path}`, { method: "POST", cookie: student.cookie });

describe("GET /me/notifications", () => {
	it("arma título y mensaje en español, de la más reciente a la más antigua y de 10 en 10", async () => {
		const doctor = await createSessionDoctor();
		const student = await createStudent();
		const startsAt = halfHour(Date.now()) + 4 * DAY;
		const { id } = await appointmentAt(doctor, student.id, startsAt);
		const [first] = (await list(student)).items;
		expect(first).toMatchObject({ type: "appointment_booked", title: "Cita reservada", readAt: null });
		const room = await row<{ name: string }>("SELECT r.name FROM cita c JOIN consultorio r ON r.id = c.consultorio_id WHERE c.id = ?", id);
		for (const part of [student.firstNames, doctor.lastNames, "Medicina", formatDate(startsAt), formatTime(startsAt), room!.name]) {
			expect(first!.message).toContain(part);
		}

		await env.DB.prepare(
			`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 10)
			 INSERT INTO notificacion (id, usuario_id, type, data, created_at)
			 SELECT 'pag-' || i, usuario_id, type, data, created_at + i FROM n, notificacion WHERE usuario_id = ?`,
		)
			.bind(student.id)
			.run();
		const page = await list(student);
		expect(page).toMatchObject({ unread: 11, meta: { total: 11, totalPages: 2 } });
		expect(page.items[0]!.id).toBe("pag-10");
		expect((await list(student, "?page=2")).items.map((item) => item.id)).toEqual([first!.id]);

		expect((await post(student, `${first!.id}/read`)).status).toBe(204);
		expect((await list(student)).unread).toBe(10);
		const other = await createStudent();
		expect((await post(other, `${first!.id}/read`)).status).toBe(404);
		expect((await list(other)).items).toEqual([]);
		expect((await post(student, "read-all")).status).toBe(204);
		expect((await list(student)).unread).toBe(0);
	});

	it("exige sesión", async () => {
		expect((await apiFetch("/me/notifications")).status).toBe(401);
	});
});
