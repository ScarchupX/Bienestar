/** Tarjetas del panel administrativo (contracts/penalties.md; FR-021). */
import { addLimaDays, limaToUtc, utcToLimaParts } from "@shared/datetime";
import type { AdminDashboard } from "@shared/dashboard";
import { beforeAll, describe, expect, it } from "vitest";
import { insertMedication } from "./clinical-helpers";
import { insertLot } from "./dbu-helpers";
import { apiFetch, createTestUser, json, loginAs } from "./helpers";
import { createAdmin, createDoctor, createStudent, DAY, insertAppointment, insertBlock } from "./schedule-helpers";

let admin: Awaited<ReturnType<typeof createAdmin>>;
beforeAll(async () => {
	admin = await createAdmin();
});

const dashboard = async () => json<AdminDashboard>(await apiFetch("/admin/dashboard", { cookie: admin.cookie }));

describe("GET /admin/dashboard", () => {
	it("cuenta estudiantes y médicos activos, y quiénes atienden hoy", async () => {
		const before = await dashboard();
		await createStudent();
		await createTestUser({ role: "student", status: "suspended" });
		const doctor = await createDoctor();
		await createDoctor();
		await createDoctor({ status: "inactive" });
		const today = utcToLimaParts(Date.now()).date;
		await insertBlock(doctor, limaToUtc(today, 23 * 60));
		await insertBlock(doctor, limaToUtc(today, 23 * 60 + 30));

		const after = await dashboard();
		expect(after.students - before.students).toBe(1);
		expect(after.doctors.active - before.doctors.active).toBe(2);
		expect(after.doctors.onShiftToday - before.doctors.onShiftToday).toBe(1);
	});

	it("cuenta las citas de hoy en hora de Lima, sin canceladas", async () => {
		const before = (await dashboard()).today;
		const doctor = await createDoctor();
		const today = utcToLimaParts(Date.now()).date;
		const cita = async (startsAt: number, status: "scheduled" | "attended" | "cancelled" | "no_show") =>
			insertAppointment((await createStudent()).id, await insertBlock(doctor, startsAt), { status });
		await cita(limaToUtc(today, 0), "attended");
		await cita(limaToUtc(today, 23 * 60 + 30), "scheduled");
		await cita(limaToUtc(today, 8 * 60), "no_show");
		await cita(limaToUtc(today, 9 * 60), "cancelled");
		await cita(limaToUtc(addLimaDays(today, -1), 23 * 60 + 30), "attended");
		await cita(limaToUtc(addLimaDays(today, 1), 0), "scheduled");

		const after = (await dashboard()).today;
		expect(after.total - before.total).toBe(3);
		expect(after.attended - before.attended).toBe(1);
		expect(after.pending - before.pending).toBe(1);
	});

	it("cuenta una vez cada medicamento en alerta", async () => {
		const before = (await dashboard()).pharmacyAlerts;
		// Stock mínimo y a la vez vencido: una sola alerta.
		const low = await insertMedication({ stock: 0 });
		await insertLot(low, { quantity: 5, expiresAt: Date.now() - DAY });
		const healthy = await insertMedication({ stock: 0 });
		await insertLot(healthy, { quantity: 500 });

		expect((await dashboard()).pharmacyAlerts - before).toBe(1);
	});

	it("solo para administradores", async () => {
		expect((await apiFetch("/admin/dashboard")).status).toBe(401);
		const student = await createStudent();
		expect((await apiFetch("/admin/dashboard", { cookie: student.cookie })).status).toBe(403);
		const doctor = await createDoctor();
		expect((await apiFetch("/admin/dashboard", { cookie: await loginAs(doctor) })).status).toBe(403);
	});
});
