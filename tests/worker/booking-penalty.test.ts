/** RN03 / FR-022: un estudiante con penalidad vigente no puede reservar (CU-05). */
import type { Availability } from "@shared/appointments";
import { utcToLimaParts } from "@shared/datetime";
import { penaltyMessage, type ApiErrorBody } from "@shared/errors";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "../../src/worker/db/client";
import { getActivePenalty } from "../../src/worker/services/penalties";
import { apiFetch, json } from "./helpers";
import { book, createDoctor, createStudent, DAY, insertBlock, insertPenalty, row, slotAt, type TestDoctor } from "./schedule-helpers";

let doctor: TestDoctor;
let offset = 2;
const newBlock = () => insertBlock(doctor, slotAt((offset += 1) * DAY));

beforeAll(async () => {
	doctor = await createDoctor();
});

describe("estudiante suspendido", () => {
	it("recibe 403 PENALTY_ACTIVE con motivo y fecha de fin y no se crea nada", async () => {
		const student = await createStudent();
		const endsAt = Date.now() + 10 * DAY;
		await insertPenalty(student.id, { endsAt, reason: "2 inasistencias injustificadas" });
		const response = await book(student.cookie, await newBlock());
		expect(response.status).toBe(403);
		expect((await json<ApiErrorBody>(response)).error).toMatchObject({
			code: "PENALTY_ACTIVE",
			message: penaltyMessage(endsAt, "2 inasistencias injustificadas"),
		});
		expect(await row("SELECT COUNT(*) AS total FROM cita WHERE estudiante_id = ?", student.id)).toEqual({ total: 0 });
	});

	it("puede consultar la disponibilidad, que informa la penalidad; también si llega antes de confirmar", async () => {
		const student = await createStudent();
		const blockId = await newBlock();
		const query = `/availability?doctorId=${doctor.id}&weekStart=${utcToLimaParts(Date.now()).date}`;
		expect((await json<Availability>(await apiFetch(query, { cookie: student.cookie }))).penalty).toBeNull();
		const endsAt = Date.now() + 5 * DAY;
		await insertPenalty(student.id, { endsAt, reason: "Motivo ficticio" });
		const after = await apiFetch(query, { cookie: student.cookie });
		expect(after.status).toBe(200);
		expect((await json<Availability>(after)).penalty).toEqual({ reason: "Motivo ficticio", endsAt });
		expect((await book(student.cookie, blockId)).status).toBe(403);
	});

	it.each([
		["revocada", { status: "revoked" as const }],
		["cumplida", { status: "completed" as const }],
		["vencida", { startsAt: Date.now() - 31 * DAY, endsAt: Date.now() - 1 }],
		["futura", { startsAt: Date.now() + DAY }],
	])("una penalidad %s no bloquea", async (_label, options) => {
		const student = await createStudent();
		await insertPenalty(student.id, options);
		expect((await book(student.cookie, await newBlock())).status).toBe(201);
	});

	it("getActivePenalty: activa desde starts_at y ya no en ends_at", async () => {
		const student = await createStudent();
		const now = Date.now();
		await insertPenalty(student.id, { startsAt: now, endsAt: now + DAY, reason: "Límite" });
		const db = getDb(env);
		expect(await getActivePenalty(db, student.id, now - 1)).toBeNull();
		expect(await getActivePenalty(db, student.id, now)).toEqual({ reason: "Límite", endsAt: now + DAY });
		expect(await getActivePenalty(db, student.id, now + DAY)).toBeNull();
	});
});
