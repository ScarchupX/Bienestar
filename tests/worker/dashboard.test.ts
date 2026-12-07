/** Inicio del estudiante (FR-035; RN03, RN05). */
import type { StudentDashboard } from "@shared/appointments";
import { academicCycleRange } from "@shared/datetime";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { getDashboard } from "../../src/worker/services/appointments";
import { apiFetch, json } from "./helpers";
import { createDoctor, createStudent, DAY, insertAppointment, insertBlock, insertPenalty, seedSpecialty, slotAt } from "./schedule-helpers";

describe("inicio del estudiante", () => {
	it("calcula los indicadores del ciclo en hora de Lima y la cita vigente más próxima", async () => {
		const student = await createStudent();
		const medicine = await createDoctor();
		const dental = await createDoctor({ specialtyId: await seedSpecialty("esp-odontologia", "Odontología") });
		// Ciclo 2031-I: del 1 de enero al 31 de julio en Lima.
		const cycle = academicCycleRange(Date.UTC(2031, 2, 15));
		const now = cycle.from + 60 * DAY;
		const add = async (doctor: typeof medicine, startsAt: number, options: Parameters<typeof insertAppointment>[2] = {}) =>
			insertAppointment(student.id, await insertBlock(doctor, startsAt), options);
		await add(medicine, cycle.from - 30 * 60_000, { status: "attended" });
		await add(medicine, cycle.from, { status: "attended" });
		await add(medicine, now - DAY, { status: "cancelled", cancelledAt: now - DAY });
		await add(medicine, now - 2 * DAY, { status: "cancelled", cancelledAt: cycle.from - 1 });
		await add(medicine, now + 9 * DAY, { updatedAt: now });
		const next = await add(dental, now + 3 * DAY, { updatedAt: now });
		const required = await add(medicine, now + 5 * DAY, { status: "reschedule_required" });

		const dashboard = await getDashboard(getDb(env), student.id, now);
		expect(dashboard.cycle).toBe("2031-I");
		expect(dashboard.kpis).toEqual({ scheduled: 2, attended: 1, cancellations: 1, cancellationLimit: 2, activePenalties: 0 });
		expect(dashboard.nextAppointment?.id).toBe(next);
		expect(dashboard.needsReschedule.map((item) => item.id)).toEqual([required]);
		expect(dashboard.penalty).toBeNull();
	});

	it("un estudiante suspendido ve el motivo y la fecha de fin; sin citas no hay cita vigente", async () => {
		const student = await createStudent();
		const endsAt = Date.now() + 12 * DAY;
		await insertPenalty(student.id, { endsAt, reason: "2 inasistencias injustificadas" });
		const response = await apiFetch("/me/dashboard", { cookie: student.cookie });
		expect(response.status).toBe(200);
		expect(await json<StudentDashboard>(response)).toMatchObject({
			penalty: { reason: "2 inasistencias injustificadas", endsAt },
			kpis: { activePenalties: 1 },
			nextAppointment: null,
			needsReschedule: [],
		});
	});

	it("una cita ya iniciada no es la vigente", async () => {
		const student = await createStudent();
		const doctor = await createDoctor();
		await insertAppointment(student.id, await insertBlock(doctor, slotAt(-DAY)));
		const dashboard = await json<StudentDashboard>(await apiFetch("/me/dashboard", { cookie: student.cookie }));
		expect(dashboard.nextAppointment).toBeNull();
	});
});
