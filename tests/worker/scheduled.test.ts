/** Cron diario que extiende la ventana publicada (research R3). */
import { addLimaDays, limaToUtc, utcToLimaParts } from "@shared/datetime";
import { publicationEnd } from "@shared/slots";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import app from "../../src/worker/index";
import { getDb } from "../../src/worker/db/client";
import { extendPublicationWindow } from "../../src/worker/scheduled";
import { createDoctor, insertTemplate, row } from "./schedule-helpers";

const DAY = 86_400_000;
const today = utcToLimaParts(Date.now()).date;
const noon = limaToUtc(today, 720);

const count = async (scheduleId: string, extra = "") =>
	(await row<{ n: number }>(`SELECT COUNT(*) AS n FROM bloque_horario WHERE horario_id = ? ${extra}`, scheduleId))!.n;

async function template(options: Parameters<typeof insertTemplate>[1] = {}) {
	const doctor = await createDoctor();
	const id = await insertTemplate(doctor, { weekdays: 127 >> 1, startMinute: 480, endMinute: 540, ...options });
	await env.DB.prepare("UPDATE horario_atencion SET generated_until_at = ? WHERE id = ?").bind(limaToUtc(today), id).run();
	return { id, doctor };
}

/** Bloques (2 por día) de lunes a sábado entre `from` y el final de la ventana de `at`. */
function expected(from: string, at: number): number {
	let total = 0;
	for (let date = from; limaToUtc(date) < publicationEnd(at); date = addLimaDays(date, 1)) {
		if (utcToLimaParts(limaToUtc(date)).weekday <= 6) total += 2;
	}
	return total;
}

describe("proceso programado", () => {
	it("publica la ventana, es idempotente y avanza un día", async () => {
		const { id } = await template();
		const db = getDb(env);
		const at = limaToUtc(today, 10);
		await extendPublicationWindow(db, at);
		expect(await count(id)).toBe(expected(today, at));
		await extendPublicationWindow(db, at);
		expect(await count(id)).toBe(expected(today, at));
		await extendPublicationWindow(db, at + DAY);
		expect(await count(id)).toBe(expected(today, at + DAY));
		const state = await row<{ until: number }>("SELECT generated_until_at AS until FROM horario_atencion WHERE id = ?", id);
		expect(state!.until).toBe(publicationEnd(at + DAY));
	});

	it("recupera varios días perdidos y aplica los cierres vigentes", async () => {
		const { id, doctor } = await template();
		const db = getDb(env);
		const at = limaToUtc(today, 10);
		await extendPublicationWindow(db, at);
		const later = at + 6 * DAY;
		const closedDate = addLimaDays(today, 30);
		await env.DB.prepare(
			"INSERT INTO cierre_horario (id, medico_id, starts_at, ends_at, reason, created_at, created_by) VALUES (?, NULL, ?, ?, 'Feriado', ?, ?)",
		)
			.bind(crypto.randomUUID(), limaToUtc(closedDate), limaToUtc(closedDate, 1440), at, doctor.id)
			.run();
		await extendPublicationWindow(db, later);
		expect(await count(id)).toBe(expected(today, later));
		const isSunday = utcToLimaParts(limaToUtc(closedDate)).weekday === 7;
		expect(await count(id, "AND status = 'closed'")).toBe(isSunday ? 0 : 2);
	});

	it("ignora las programaciones dadas de baja o vencidas", async () => {
		const off = await template({ deactivated: true });
		const expired = await template({ validFrom: "2020-01-01", validTo: "2020-02-01" });
		await extendPublicationWindow(getDb(env), noon);
		expect(await count(off.id)).toBe(0);
		expect(await count(expired.id)).toBe(0);
	});

	it("el Worker expone el manejador scheduled", async () => {
		const { id } = await template();
		expect(typeof app.scheduled).toBe("function");
		await app.scheduled({ scheduledTime: noon }, env);
		expect(await count(id)).toBeGreaterThan(0);
	});
});
