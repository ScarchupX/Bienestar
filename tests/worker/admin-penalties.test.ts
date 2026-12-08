/** Gestión de penalidades y faltas por el administrador (contracts/penalties.md; FR-001a, FR-006 a FR-008). */
import type { Appointment, AppointmentList } from "@shared/appointments";
import { limaToUtc } from "@shared/datetime";
import type { ApiErrorBody } from "@shared/errors";
import { cycleOf, type AdminAbsenceList, type AdminPenalty, type AdminPenaltyList } from "@shared/penalties";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { changeAttendance } from "../../src/worker/services/attendance";
import { appointmentAt, createSessionDoctor, halfHour, type SessionDoctor } from "./clinical-helpers";
import { insertAbsence, setAbsenceControlStart, type AbsenceOptions } from "./dbu-helpers";
import { apiFetch, json } from "./helpers";
import { book, createAdmin, createStudent, DAY, insertBlock, insertPenalty, row } from "./schedule-helpers";

const REASON = "Sustento ficticio presentado a la DBU";

let admin: Awaited<ReturnType<typeof createAdmin>>;
let doctor: SessionDoctor;

beforeAll(async () => {
	await setAbsenceControlStart();
	admin = await createAdmin();
	doctor = await createSessionDoctor();
});

type Student = Awaited<ReturnType<typeof createStudent>>;

async function absenceFor(student: Student, startsAt: number, options: AbsenceOptions = {}) {
	const { id } = await appointmentAt(doctor, student.id, halfHour(startsAt));
	await insertAbsence(id, options);
	return id;
}

/** Penalidad activa con sus dos faltas de origen. */
async function sanctioned() {
	const student = await createStudent();
	const penaltyId = await insertPenalty(student.id);
	const first = await absenceFor(student, Date.now() - 3 * DAY, { penaltyId });
	const second = await absenceFor(student, Date.now() - 2 * DAY, { penaltyId });
	await env.DB.prepare("UPDATE penalidad SET first_cita_id = ?, second_cita_id = ? WHERE id = ?").bind(first, second, penaltyId).run();
	return { student, penaltyId, first, second };
}

const asAdmin = (path: string, body?: unknown) =>
	apiFetch(path, { method: body === undefined ? "GET" : "POST", cookie: admin.cookie, body });

const list = async (query = "") => json<AdminPenaltyList>(await asAdmin(`/admin/penalties${query}`));

const absences = async () => (await json<AdminAbsenceList>(await asAdmin("/admin/absences"))).items;

const absence = (id: string) =>
	row(
		`SELECT state, note, confirmed_at AS confirmedAt, confirmed_by AS confirmedBy, resolved_by AS resolvedBy
		 FROM inasistencia WHERE cita_id = ?`,
		id,
	);

const errorOf = async (response: Response) => (await json<ApiErrorBody>(response)).error.code;

describe("listado de penalidades (FR-006)", () => {
	it("cuenta por estado, trata la vencida como Cumplida, filtra y pagina de 10 en 10", async () => {
		const student = await createStudent();
		const now = Date.now();
		for (let index = 0; index < 9; index += 1) {
			await insertPenalty(student.id, { status: "completed", startsAt: now - (100 + index) * DAY, endsAt: now - 60 * DAY });
		}
		await insertPenalty(student.id, { status: "revoked", startsAt: now - 50 * DAY });
		const expired = await insertPenalty(student.id, { startsAt: now - 31 * DAY, endsAt: now - 1 });
		const running = await insertPenalty(student.id, { startsAt: now - DAY });

		const all = await list();
		expect(all.counts).toEqual({ total: 12, active: 1, completed: 10, revoked: 1 });
		expect(all.items).toHaveLength(10);
		expect(all.meta).toMatchObject({ page: 1, total: 12, totalPages: 2 });
		expect((await list("?page=2")).items).toHaveLength(2);
		expect((await list("?status=active")).items.map((item) => item.id)).toEqual([running]);
		const completed = await list("?status=completed");
		expect(completed.meta.total).toBe(10);
		expect(completed.items[0]).toMatchObject({ id: expired, status: "completed", appointments: [] });

		const revoke = await asAdmin(`/admin/penalties/${expired}/revoke`, { reason: REASON });
		expect(revoke.status).toBe(409);
		expect(await errorOf(revoke)).toBe("PENALTY_NOT_ACTIVE");
	});
});

describe("revocar (FR-007)", () => {
	it("exige motivo de 10 a 500 caracteres, deja autor y fecha, perdona las faltas y permite reservar", async () => {
		const { student, penaltyId, first, second } = await sanctioned();
		const block = await insertBlock(await createSessionDoctor(), halfHour(Date.now()) + 3 * DAY);
		expect((await book(student.cookie, block)).status).toBe(403);
		for (const reason of ["corto", "x".repeat(501)]) {
			expect((await asAdmin(`/admin/penalties/${penaltyId}/revoke`, { reason })).status).toBe(400);
		}

		const response = await asAdmin(`/admin/penalties/${penaltyId}/revoke`, { reason: REASON });
		expect(response.status).toBe(200);
		const penalty = await json<AdminPenalty>(response);
		expect(penalty).toMatchObject({ status: "revoked", revocation: { reason: REASON } });
		expect(penalty.revocation!.at).toBeGreaterThan(0);
		expect(penalty.appointments.map((item) => item.startsAt)).toHaveLength(2);
		expect(await absence(first)).toMatchObject({ state: "forgiven", note: REASON, resolvedBy: admin.id });
		expect(await absence(second)).toMatchObject({ state: "forgiven" });
		expect((await book(student.cookie, block)).status).toBe(201);

		const again = await asAdmin(`/admin/penalties/${penaltyId}/revoke`, { reason: REASON });
		expect(await errorOf(again)).toBe("PENALTY_NOT_ACTIVE");
		expect((await asAdmin("/admin/penalties/no-existe/revoke", { reason: REASON })).status).toBe(404);
	});

	it("conserva las citas de origen de una penalidad revocada al deshacer", async () => {
		const student = await createStudent();
		const startsAt = halfHour(Date.now()) - 2 * DAY;
		await absenceFor(student, startsAt);
		const { id } = await appointmentAt(doctor, student.id, startsAt + DAY);
		const now = Date.now();
		for (const kind of ["noShow", "undoNoShow"] as const) {
			await changeAttendance(getDb(env), { doctorId: doctor.id, appointmentId: id, kind, now });
		}
		const item = (await list("?status=revoked")).items.find((entry) => entry.student.studentCode === student.code);
		expect(item!.appointments).toHaveLength(2);
	});
});

describe("faltas por resolver (FR-001a)", () => {
	it("lista las pendientes, las computables del ciclo y las antiguas con otra pendiente de ese ciclo", async () => {
		const student = await createStudent();
		const old = limaToUtc("2025-03-03", 600);
		const pending = await absenceFor(student, old, { origin: "system", state: "pending" });
		const companion = await absenceFor(student, old + DAY);
		const lonely = await absenceFor(await createStudent(), old + 2 * DAY);
		const current = await absenceFor(await createStudent(), Date.now() - DAY, { cycle: cycleOf(Date.now()) });
		const ids = (await absences()).map((item) => item.appointmentId);
		expect(ids).toEqual(expect.arrayContaining([pending, companion, current]));
		expect(ids).not.toContain(lonely);
	});

	it("confirmar la hace computable y sanciona si es la segunda; justificar conserva la confirmación", async () => {
		const student = await createStudent();
		const first = await absenceFor(student, limaToUtc("2026-03-02", 600), { origin: "system", state: "pending" });
		const second = await absenceFor(student, limaToUtc("2026-03-03", 600), { origin: "system", state: "pending" });
		const one = await asAdmin(`/admin/absences/${first}/confirm`, {});
		expect(await one.json()).toEqual({ penaltyCreated: false });
		expect(await absence(first)).toMatchObject({ state: "countable", confirmedBy: admin.id });

		const confirmedAt = (await absence(first))!.confirmedAt;
		const justify = await asAdmin(`/admin/absences/${first}/justify`, { reason: REASON });
		expect(justify.status).toBe(204);
		expect(await absence(first)).toMatchObject({ state: "justified", confirmedAt, confirmedBy: admin.id, note: REASON });

		// La justificada no cuenta: confirmar la segunda no sanciona.
		expect(await (await asAdmin(`/admin/absences/${second}/confirm`, {})).json()).toEqual({ penaltyCreated: false });
		const third = await absenceFor(student, limaToUtc("2026-03-04", 600), { origin: "system", state: "pending" });
		expect(await (await asAdmin(`/admin/absences/${third}/confirm`, {})).json()).toEqual({ penaltyCreated: true });

		for (const path of [`${first}/confirm`, `${second}/confirm`, `${second}/justify`]) {
			expect(await errorOf(await asAdmin(`/admin/absences/${path}`, { reason: REASON }))).toBe("ABSENCE_ALREADY_RESOLVED");
		}
		expect((await asAdmin("/admin/absences/no-existe/confirm", {})).status).toBe(404);
		expect((await asAdmin(`/admin/absences/${third}/justify`, {})).status).toBe(400);
	});
});

describe("privacidad y permisos (FR-007a)", () => {
	it("estudiante y médico reciben 403", async () => {
		const student = await createStudent();
		for (const cookie of [student.cookie, doctor.cookie]) {
			for (const path of ["/admin/penalties", "/admin/absences"]) {
				expect((await apiFetch(path, { cookie })).status).toBe(403);
			}
			for (const path of ["/admin/penalties/x/revoke", "/admin/absences/x/confirm", "/admin/absences/x/justify"]) {
				expect((await apiFetch(path, { method: "POST", cookie, body: { reason: REASON } })).status).toBe(403);
			}
		}
	});

	it("el estudiante ve que la falta fue justificada, nunca el motivo", async () => {
		const student = await createStudent();
		const justified = await absenceFor(student, Date.now() - 3 * DAY);
		const plain = await absenceFor(student, Date.now() - 2 * DAY, { state: "pending", origin: "system" });
		await asAdmin(`/admin/absences/${justified}/justify`, { reason: REASON });
		const mine = async () => {
			const text = await (await apiFetch("/me/appointments", { cookie: student.cookie })).text();
			expect(text).not.toContain(REASON);
			return new Map((JSON.parse(text) as AppointmentList).items.map((item: Appointment) => [item.id, item.justified]));
		};
		expect(await mine()).toEqual(new Map([[justified, true], [plain, false]]));
		// Si el médico la deshace, la cita deja de ser Inasistencia y ya no lleva la etiqueta.
		await env.DB.prepare("UPDATE cita SET status = 'scheduled', no_show_at = NULL WHERE id = ?").bind(justified).run();
		expect((await mine()).get(justified)).toBe(false);
	});
});
