/** Penalidad automática por inasistencias (FR-002, FR-003, FR-005; RN03, RN04). */
import { limaToUtc } from "@shared/datetime";
import { penaltyMessage } from "@shared/errors";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { changeAttendance } from "../../src/worker/services/attendance";
import { getActivePenalty } from "../../src/worker/services/penalties";
import { appointmentAt, createSessionDoctor, type SessionDoctor } from "./clinical-helpers";
import { insertAbsence, setAbsenceControlStart } from "./dbu-helpers";
import { createStudent, DAY, insertPenalty, row } from "./schedule-helpers";

const MINUTE = 60_000;

interface PenaltyRow {
	id: string;
	status: string;
	starts_at: number;
	ends_at: number;
	first_cita_id: string | null;
	second_cita_id: string | null;
	revoked_by: string | null;
}

beforeAll(() => setAbsenceControlStart());

async function patient() {
	return { doctor: await createSessionDoctor(), student: await createStudent() };
}

type Patient = Awaited<ReturnType<typeof patient>>;

const appointment = async ({ doctor, student }: Patient, date: string) =>
	appointmentAt(doctor, student.id, limaToUtc(date, 600));

const act = (doctor: SessionDoctor, id: string, kind: "noShow" | "undoNoShow", now: number) =>
	changeAttendance(getDb(env), { doctorId: doctor.id, appointmentId: id, kind, now });

/** Cita en `date` marcada como inasistencia por el médico 20 minutos después. */
async function miss(who: Patient, date: string) {
	const { id, startsAt } = await appointment(who, date);
	const at = startsAt + 20 * MINUTE;
	await act(who.doctor, id, "noShow", at);
	return { id, at };
}

const penalties = async (studentId: string) =>
	(await env.DB.prepare("SELECT * FROM penalidad WHERE estudiante_id = ? ORDER BY starts_at").bind(studentId).all<PenaltyRow>())
		.results;

const absence = (id: string) =>
	row<{ state: string; penaltyId: string | null; cycle: string }>(
		"SELECT state, penalidad_id AS penaltyId, cycle FROM inasistencia WHERE cita_id = ?",
		id,
	);

describe("creación", () => {
	it("la segunda falta del ciclo crea una penalidad ligada a ambas, hasta el final del día 30", async () => {
		const who = await patient();
		const first = await miss(who, "2026-03-02");
		expect(await penalties(who.student.id)).toEqual([]);
		const second = await miss(who, "2026-03-10");
		const [penalty, ...rest] = await penalties(who.student.id);
		expect(rest).toEqual([]);
		expect(penalty).toMatchObject({
			status: "active",
			starts_at: second.at,
			ends_at: limaToUtc("2026-04-10"),
			first_cita_id: first.id,
			second_cita_id: second.id,
		});
		expect(await absence(first.id)).toMatchObject({ penaltyId: penalty!.id, cycle: "2026-1" });
		expect(await absence(second.id)).toMatchObject({ penaltyId: penalty!.id });
		expect(penaltyMessage(penalty!.ends_at, "motivo")).toBe("No puedes reservar hasta el 09/04/2026: motivo.");
	});

	it("julio y agosto son ciclos distintos y no suman", async () => {
		const who = await patient();
		await miss(who, "2026-07-30");
		const august = await miss(who, "2026-08-03");
		expect(await penalties(who.student.id)).toEqual([]);
		expect(await absence(august.id)).toMatchObject({ cycle: "2026-2" });
	});

	it("una falta sancionada no vuelve a contar y la penalidad siguiente empieza al terminar la anterior", async () => {
		const who = await patient();
		await miss(who, "2026-03-02");
		await miss(who, "2026-03-03");
		await miss(who, "2026-03-04");
		expect(await penalties(who.student.id)).toHaveLength(1);
		const fourth = await miss(who, "2026-03-05");
		const [first, chained] = await penalties(who.student.id);
		expect(chained).toMatchObject({ starts_at: first!.ends_at, ends_at: first!.ends_at + 30 * DAY });
		expect(await getActivePenalty(getDb(env), who.student.id, fourth.at)).toMatchObject({ endsAt: chained!.ends_at });
	});

	it("dos marcas simultáneas crean una sola", async () => {
		const who = await patient();
		await insertAbsence((await appointment(who, "2026-03-02")).id);
		const { id, startsAt } = await appointment(who, "2026-03-03");
		await Promise.allSettled([
			act(who.doctor, id, "noShow", startsAt + 20 * MINUTE),
			act(who.doctor, id, "noShow", startsAt + 20 * MINUTE),
		]);
		expect(await penalties(who.student.id)).toHaveLength(1);
	});
});

describe("deshacer una falta (FR-005)", () => {
	it("revoca la activa, libera ambas faltas y conserva las citas de origen", async () => {
		const who = await patient();
		const first = await miss(who, "2026-03-02");
		const second = await miss(who, "2026-03-03");
		await act(who.doctor, second.id, "undoNoShow", second.at + MINUTE);
		expect(await penalties(who.student.id)).toMatchObject([
			{ status: "revoked", revoked_by: who.doctor.id, first_cita_id: first.id, second_cita_id: second.id },
		]);
		expect(await absence(first.id)).toMatchObject({ state: "countable", penaltyId: null });
		expect(await absence(second.id)).toMatchObject({ state: "undone", penaltyId: null });
		await act(who.doctor, second.id, "noShow", second.at + 2 * MINUTE);
		expect((await penalties(who.student.id)).map((p) => p.status).sort()).toEqual(["active", "revoked"]);
	});

	it("la falta liberada sanciona junto con una tercera", async () => {
		const who = await patient();
		const first = await miss(who, "2026-03-02");
		const second = await miss(who, "2026-03-03");
		const third = await miss(who, "2026-03-04");
		// El plazo para deshacer es el día de la marca; se rehace la de la segunda cita ese mismo día.
		await env.DB.prepare("UPDATE cita SET no_show_at = ? WHERE id = ?").bind(third.at, second.id).run();
		await act(who.doctor, second.id, "undoNoShow", third.at + MINUTE);
		const active = (await penalties(who.student.id)).filter((p) => p.status === "active");
		expect(active).toMatchObject([{ first_cita_id: first.id, second_cita_id: third.id }]);
	});

	it.each([
		["cumplida", "completed", DAY],
		["revocada", "revoked", DAY],
		["activa ya vencida", "active", -1],
	] as const)("no cambia una penalidad %s", async (_label, status, remaining) => {
		const who = await patient();
		const now = Date.now();
		const penaltyId = await insertPenalty(who.student.id, { status, startsAt: now - 30 * DAY, endsAt: now + remaining });
		const first = await appointment(who, "2026-03-02");
		await insertAbsence(first.id, { penaltyId });
		const second = await appointment(who, "2026-03-03");
		await insertAbsence(second.id, { penaltyId });
		await act(who.doctor, second.id, "undoNoShow", Date.now());
		expect(await penalties(who.student.id)).toMatchObject([{ status }]);
		expect(await absence(first.id)).toMatchObject({ penaltyId });
	});
});
