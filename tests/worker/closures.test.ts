/** CU-15 (RF21; FR-007): cierres de bloques, rangos, días y feriados, y reapertura. */
import type { ApiErrorBody } from "@shared/errors";
import { addLimaDays, limaToUtc, limaWeekStart } from "@shared/datetime";
import type { Closure } from "@shared/schedules";
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { apiFetch, json } from "./helpers";
import { createAdmin, createDoctor, createStudent, insertAppointment, insertBlock, row, type TestDoctor } from "./schedule-helpers";

/** Lunes de dentro de dos semanas: siempre futuro y dentro de la ventana publicada. */
const monday = limaWeekStart(Date.now() + 14 * 86_400_000);
let admin: Awaited<ReturnType<typeof createAdmin>>;

beforeAll(async () => {
	admin = await createAdmin();
});

const close = (body: Record<string, unknown>) =>
	apiFetch("/admin/closures", { method: "POST", cookie: admin.cookie, body: { reason: "Motivo del cierre", ...body } });
const reopen = (path: string) => apiFetch(`/admin/${path}/reopen`, { method: "POST", cookie: admin.cookie });
const status = async (blockId: string) =>
	(await row<{ status: string }>("SELECT status FROM bloque_horario WHERE id = ?", blockId))!.status;

async function dayWithBlocks(offset: number, doctor?: TestDoctor) {
	const owner = doctor ?? (await createDoctor());
	const date = addLimaDays(monday, offset);
	const blocks = [];
	for (const minute of [480, 510, 540]) blocks.push(await insertBlock(owner, limaToUtc(date, minute)));
	return { doctor: owner, date, blocks };
}

describe("cierres", () => {
	it("cierra un bloque, un rango o el día de un médico, sin tocar a los demás", async () => {
		const first = await dayWithBlocks(0);
		const second = await dayWithBlocks(0);
		expect((await close({ doctorId: first.doctor.id, date: first.date, from: "08:00", to: "08:30" })).status).toBe(201);
		expect(await Promise.all(first.blocks.map(status))).toEqual(["closed", "open", "open"]);
		expect((await close({ doctorId: first.doctor.id, date: first.date, from: "08:30", to: "09:30" })).status).toBe(201);
		expect(await Promise.all(first.blocks.map(status))).toEqual(["closed", "closed", "closed"]);
		expect(await Promise.all(second.blocks.map(status))).toEqual(["open", "open", "open"]);
		expect((await close({ doctorId: second.doctor.id, date: second.date })).status).toBe(201);
		expect(await Promise.all(second.blocks.map(status))).toEqual(["closed", "closed", "closed"]);
	});

	it("un feriado cierra a todos los médicos y deja auditoría; lo generado después nace cerrado", async () => {
		const first = await dayWithBlocks(1);
		const second = await dayWithBlocks(1);
		expect((await close({ date: first.date, reason: "Feriado institucional" })).status).toBe(201);
		expect(await Promise.all([...first.blocks, ...second.blocks].map(status))).toEqual(Array(6).fill("closed"));
		expect(await row("SELECT actor_usuario_id AS actor FROM evento_seguridad WHERE type = 'CLOSURE_CREATED' AND target_usuario_id IS NULL")).toEqual({
			actor: admin.id,
		});

		const doctor = await createDoctor();
		const created = await apiFetch("/admin/schedules", {
			method: "POST",
			cookie: admin.cookie,
			body: {
				doctorId: doctor.id,
				roomId: doctor.roomId,
				weekdays: [1, 2, 3],
				shift: "morning",
				startTime: "08:00",
				endTime: "09:00",
				validFrom: monday,
				validTo: addLimaDays(monday, 6),
			},
		});
		expect(created.status).toBe(201);
		const generated = await env.DB.prepare("SELECT status FROM bloque_horario WHERE medico_id = ? AND starts_at >= ? AND starts_at < ?")
			.bind(doctor.id, limaToUtc(first.date), limaToUtc(addLimaDays(first.date, 1)))
			.all<{ status: string }>();
		expect(generated.results.map((item) => item.status)).toEqual(["closed", "closed"]);
	});

	it("valida el motivo, el rango y la fecha", async () => {
		const date = addLimaDays(monday, 2);
		expect((await close({ date, reason: "no" })).status).toBe(400);
		expect((await close({ date, from: "10:00", to: "09:00" })).status).toBe(400);
		expect((await close({ date: "2020-01-06" })).status).toBe(400);
		expect((await close({ date, doctorId: "no-existe" })).status).toBe(400);
	});

	it("lista los vigentes y reabre; el bloque cubierto por otro cierre sigue cerrado", async () => {
		const { doctor, date, blocks } = await dayWithBlocks(3);
		const wide = await json<{ id: string }>(await close({ doctorId: doctor.id, date, from: "08:00", to: "09:00" }));
		const narrow = await json<{ id: string }>(await close({ doctorId: doctor.id, date, from: "08:30", to: "09:30" }));
		const { items } = await json<{ items: Closure[] }>(await apiFetch("/admin/closures", { cookie: admin.cookie }));
		expect(items.find((item) => item.id === wide.id)).toMatchObject({ doctorId: doctor.id, reason: "Motivo del cierre" });

		expect((await reopen(`closures/${wide.id}`)).status).toBe(204);
		expect(await Promise.all(blocks.map(status))).toEqual(["open", "closed", "closed"]);
		expect((await reopen(`closures/${narrow.id}`)).status).toBe(204);
		expect(await Promise.all(blocks.map(status))).toEqual(["open", "open", "open"]);
		expect((await reopen(`closures/${wide.id}`)).status).toBe(404);
		expect(await row("SELECT COUNT(*) AS total FROM evento_seguridad WHERE type = 'CLOSURE_REOPENED'")).toEqual({ total: 2 });
	});

	it("reabre un bloque suelto solo si está cerrado y no empezó", async () => {
		const { doctor, date, blocks } = await dayWithBlocks(4);
		await close({ doctorId: doctor.id, date });
		expect((await reopen(`blocks/${blocks[0]}`)).status).toBe(204);
		expect(await status(blocks[0]!)).toBe("open");
		const again = await reopen(`blocks/${blocks[0]}`);
		expect(again.status).toBe(409);
		expect((await json<ApiErrorBody>(again)).error.code).toBe("SLOT_UNAVAILABLE");
		const past = await insertBlock(doctor, limaToUtc("2026-01-05", 480), { status: "closed" });
		expect((await reopen(`blocks/${past}`)).status).toBe(409);
		expect((await reopen("blocks/no-existe")).status).toBe(404);
	});

	it("ni la lista de cierres ni el 409 de citas afectadas contienen el motivo de consulta (FR-037)", async () => {
		const { doctor, date, blocks } = await dayWithBlocks(5);
		const student = await createStudent();
		await insertAppointment(student.id, blocks[0]!, { reason: "PRIVADO-456" });
		const conflict = await close({ doctorId: doctor.id, date });
		expect(conflict.status).toBe(409);
		const text = await conflict.text();
		expect(text).toContain(student.code!);
		expect(text).not.toContain("PRIVADO-456");
		expect(await (await apiFetch("/admin/closures", { cookie: admin.cookie })).text()).not.toContain("PRIVADO-456");
	});
});
