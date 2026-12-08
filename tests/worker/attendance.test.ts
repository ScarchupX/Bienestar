/** Llegada e inasistencia (FR-003 a FR-005a, FR-034; RN06, RN09). */
import { limaToUtc } from "@shared/datetime";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { changeAttendance, type AttendanceAction } from "../../src/worker/services/attendance";
import { appointmentAt, auditRows, createSessionDoctor, insertConsultation, type SessionDoctor } from "./clinical-helpers";
import { insertAbsence, setAbsenceControlStart } from "./dbu-helpers";
import { createStudent, DAY, insertAppointment, insertBlock, row, type AppointmentOptions } from "./schedule-helpers";

const START = limaToUtc("2026-03-10", 600);
const MINUTE = 60_000;

beforeAll(() => setAbsenceControlStart());

async function setup(options: AppointmentOptions & { arrivedAt?: number } = {}, startsAt = START) {
	const doctor = await createSessionDoctor();
	const student = await createStudent();
	const { id } = await appointmentAt(doctor, student.id, startsAt, options);
	return { doctor, student, id };
}

const act = (doctor: SessionDoctor, id: string, kind: AttendanceAction, now: number) =>
	changeAttendance(getDb(env), { doctorId: doctor.id, appointmentId: id, kind, now });

const stored = (id: string) => row("SELECT status, arrived_at AS arrivedAt, arrival_late AS late FROM cita WHERE id = ?", id);

describe("llegada", () => {
	it("se marca el día de la cita, también antes de la hora, sin cambiar el estado", async () => {
		const { doctor, id } = await setup();
		const result = await act(doctor, id, "arrival", START - 60 * MINUTE);
		expect(result).toMatchObject({ status: "scheduled", arrivedAt: START - 60 * MINUTE, lateRecord: false });
		expect(await auditRows(doctor.id)).toMatchObject([{ action: "arrival_marked", resource_id: id }]);
	});

	it("hasta 3 días después queda como registro tardío; al cuarto día se rechaza", async () => {
		const late = await setup();
		expect(await act(late.doctor, late.id, "arrival", limaToUtc("2026-03-13", 1439))).toMatchObject({ lateRecord: true });
		const expired = await setup();
		await expect(act(expired.doctor, expired.id, "arrival", limaToUtc("2026-03-14"))).rejects.toMatchObject({
			code: "ARRIVAL_NOT_ALLOWED",
		});
	});

	it.each(["cancelled", "reschedule_required"] as const)("se rechaza en una cita %s", async (status) => {
		const { doctor, id } = await setup({ status });
		await expect(act(doctor, id, "arrival", START)).rejects.toMatchObject({ code: "ARRIVAL_NOT_ALLOWED" });
	});

	it("se rechaza en una cita futura y una ajena responde 404", async () => {
		const { doctor, id } = await setup();
		await expect(act(doctor, id, "arrival", START - 2 * DAY)).rejects.toMatchObject({ code: "ARRIVAL_NOT_ALLOWED" });
		await expect(act(await createSessionDoctor(), id, "arrival", START)).rejects.toMatchObject({ code: "NOT_FOUND" });
	});

	it("se deshace solo el día en que se marcó, sin consulta y conservando el borrador", async () => {
		const { doctor, id } = await setup({ arrivedAt: START });
		await env.DB.prepare("INSERT INTO borrador_consulta VALUES (?, ?, '{}', 1, 'e', 1)").bind(id, doctor.id).run();
		await expect(act(doctor, id, "undoArrival", START + DAY)).rejects.toMatchObject({ code: "ARRIVAL_UNDO_NOT_ALLOWED" });
		await act(doctor, id, "undoArrival", START + MINUTE);
		expect(await stored(id)).toEqual({ status: "scheduled", arrivedAt: null, late: 0 });
		expect(await row("SELECT 1 AS n FROM borrador_consulta WHERE cita_id = ?", id)).toEqual({ n: 1 });

		const saved = await setup({ arrivedAt: START });
		await insertConsultation(saved.id);
		await expect(act(saved.doctor, saved.id, "undoArrival", START)).rejects.toMatchObject({ code: "ARRIVAL_UNDO_NOT_ALLOWED" });
	});
});

describe("inasistencia (RN06)", () => {
	it("se rechaza antes de los 10 minutos indicando la hora y se admite a los 10 exactos", async () => {
		const { doctor, id } = await setup();
		await expect(act(doctor, id, "noShow", START + 10 * MINUTE - 1)).rejects.toMatchObject({
			code: "NO_SHOW_TOO_EARLY",
			message: "Podrás marcar la inasistencia desde las 10:10.",
		});
		expect(await act(doctor, id, "noShow", START + 10 * MINUTE)).toMatchObject({ status: "no_show" });
		// El bloque no se libera.
		await expect(insertAppointmentOnSameBlock(id)).rejects.toThrow(/UNIQUE/);
	});

	it("se rechaza con la llegada registrada", async () => {
		const { doctor, id } = await setup({ arrivedAt: START });
		await expect(act(doctor, id, "noShow", START + DAY)).rejects.toMatchObject({ code: "NO_SHOW_NOT_ALLOWED" });
	});

	it("se deshace solo el día en que se marcó, aunque haya otra cita de la especialidad", async () => {
		const { doctor, student, id } = await setup();
		await act(doctor, id, "noShow", START + 20 * MINUTE);
		await insertAppointment(student.id, await insertBlock(doctor, Math.ceil(Date.now() / 1_800_000) * 1_800_000 + 5 * DAY), {});
		await expect(act(doctor, id, "undoNoShow", START + DAY)).rejects.toMatchObject({ code: "NO_SHOW_UNDO_NOT_ALLOWED" });
		expect(await act(doctor, id, "undoNoShow", START + 30 * MINUTE)).toMatchObject({ status: "scheduled" });
		expect((await auditRows(doctor.id)).map((entry) => entry.action)).toEqual(["no_show_marked", "no_show_undone"]);
	});

	it("dos peticiones simultáneas dejan un solo cambio", async () => {
		const { doctor, id } = await setup();
		const results = await Promise.allSettled([
			act(doctor, id, "noShow", START + 20 * MINUTE),
			act(doctor, id, "noShow", START + 20 * MINUTE),
		]);
		expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
		expect(await auditRows(doctor.id)).toHaveLength(1);
	});
});

async function insertAppointmentOnSameBlock(appointmentId: string) {
	const block = await row<{ id: string }>("SELECT bloque_id AS id FROM cita WHERE id = ?", appointmentId);
	return insertAppointment((await createStudent()).id, block!.id);
}

const absence = (id: string) => row("SELECT origin, state, cycle FROM inasistencia WHERE cita_id = ?", id);

describe("registro de la falta (feature 004: FR-001, FR-005)", () => {
	it("la marca del médico crea una falta computable; deshacer la deja anulada y volver a marcar la recupera", async () => {
		const { doctor, id } = await setup();
		await act(doctor, id, "noShow", START + 20 * MINUTE);
		expect(await absence(id)).toEqual({ origin: "doctor", state: "countable", cycle: "2026-1" });
		await act(doctor, id, "undoNoShow", START + 30 * MINUTE);
		expect(await absence(id)).toMatchObject({ state: "undone" });
		await act(doctor, id, "noShow", START + 40 * MINUTE);
		expect(await absence(id)).toMatchObject({ state: "countable" });
	});

	it("pasado el plazo de 3 días el médico ya no puede marcarla", async () => {
		const last = await setup();
		await act(last.doctor, last.id, "noShow", limaToUtc("2026-03-13", 1439));
		const expired = await setup();
		await expect(act(expired.doctor, expired.id, "noShow", limaToUtc("2026-03-14"))).rejects.toMatchObject({
			code: "NO_SHOW_NOT_ALLOWED",
		});
	});

	it("una marca del Sistema no puede deshacerse", async () => {
		const { doctor, id } = await setup();
		await insertAbsence(id, { origin: "system", state: "pending" });
		await expect(act(doctor, id, "undoNoShow", Date.now())).rejects.toMatchObject({ code: "NO_SHOW_UNDO_NOT_ALLOWED" });
		expect(await absence(id)).toMatchObject({ origin: "system", state: "pending" });
	});

	it("una cita anterior al corte no genera falta", async () => {
		await setAbsenceControlStart(START + 1);
		const { doctor, id } = await setup();
		expect(await act(doctor, id, "noShow", START + 20 * MINUTE)).toMatchObject({ status: "no_show" });
		expect(await absence(id)).toBeNull();
		await setAbsenceControlStart();
	});

	it.each(["justified", "forgiven"] as const)("deshacer y volver a marcar no cambia una falta %s", async (state) => {
		const { doctor, student, id } = await setup();
		await insertAbsence(id, { state });
		await act(doctor, id, "undoNoShow", Date.now());
		await act(doctor, id, "noShow", START + 20 * MINUTE);
		expect(await absence(id)).toMatchObject({ state });
		expect(await row("SELECT 1 FROM penalidad WHERE estudiante_id = ?", student.id)).toBeNull();
	});
});
