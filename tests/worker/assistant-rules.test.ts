/** Reglas del asistente: datos personales, límite diario e información oficial (feature 005, CU-19). */
import { env } from "cloudflare:workers";
import { REGULATION, URGENCY_NOTICE } from "@shared/appointments";
import { containsPersonalData } from "@shared/assistant";
import { assistantInput } from "@shared/schemas/assistant";
import { describe, expect, it } from "vitest";
import { buildInstructions } from "../../src/worker/assistant/knowledge";
import { getDb } from "../../src/worker/db/client";
import { refundQuestion, takeQuestion } from "../../src/worker/services/assistant-usage";
import { createTestUser, seedCatalogs } from "./helpers";

/** Jueves 10/12/2026 10:00 en Lima. */
const NOW = Date.UTC(2026, 11, 10, 15, 0);

describe("datos personales en la pregunta (FR-019a)", () => {
	it.each([
		"mi correo es ana.demo@unsch.edu.pe",
		"mi DNI es 12345678",
		"soy el código 20260001",
		"llámame al 999 999 999",
		"llámame al 999-999-999",
	])("detecta: %s", (text) => {
		expect(containsPersonalData(text)).toBe(true);
	});

	it.each(["¿Puedo cancelar 24 horas antes?", "¿Atienden de 07:30 a 16:30?", "¿Hay atención en 2026?"])(
		"deja pasar: %s",
		(text) => {
			expect(containsPersonalData(text)).toBe(false);
		},
	);
});

describe("forma de la petición (FR-022)", () => {
	const user = (content: string) => ({ role: "user", content });
	const assistant = (content: string) => ({ role: "assistant", content });
	const valid = (messages: unknown[]) => assistantInput.safeParse({ messages }).success;

	it("acepta hasta 300 caracteres y respuestas anteriores largas", () => {
		expect(valid([user("a".repeat(300))])).toBe(true);
		expect(valid([user("Hola"), assistant("a".repeat(2000)), user("¿Y mañana?")])).toBe(true);
	});

	it.each([
		["sin mensajes", []],
		["pregunta vacía", [user("   ")]],
		["301 caracteres", [user("a".repeat(301))]],
		["7 mensajes", Array.from({ length: 7 }, () => user("Hola"))],
		["el último es del asistente", [user("Hola"), assistant("Hola")]],
	])("rechaza: %s", (_name, messages) => {
		expect(valid(messages)).toBe(false);
	});
});

describe("límite de 20 preguntas al día (FR-022)", () => {
	it("no pasa de 20 ni con peticiones simultáneas y devolver una resta 1", async () => {
		const { id } = await createTestUser();
		const db = getDb(env);
		const results = await Promise.all(Array.from({ length: 25 }, () => takeQuestion(db, id, NOW)));
		const accepted = results.filter((remaining) => remaining !== null);
		expect(accepted.sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, index) => index));

		await refundQuestion(db, id, NOW);
		expect(await takeQuestion(db, id, NOW)).toBe(0);
		expect(await takeQuestion(db, id, NOW)).toBeNull();
	});

	it("vuelve a cero a las 00:00 de Lima", async () => {
		const { id } = await createTestUser();
		const db = getDb(env);
		for (let i = 0; i < 20; i += 1) await takeQuestion(db, id, NOW);
		expect(await takeQuestion(db, id, Date.UTC(2026, 11, 11, 4, 59))).toBeNull();
		expect(await takeQuestion(db, id, Date.UTC(2026, 11, 11, 5, 0))).toBe(19);
	});

	it.each([21, -1])("la tabla no admite %i preguntas", async (questions) => {
		const { id } = await createTestUser();
		await expect(
			env.DB.prepare("INSERT INTO uso_asistente (usuario_id, day, questions) VALUES (?, ?, ?)")
				.bind(id, "2026-12-10", questions)
				.run(),
		).rejects.toThrow(/CHECK/);
	});
});

describe("información oficial (FR-017a)", () => {
	it("reúne reglamento, atención, especialidades y reglas de respuesta", async () => {
		await seedCatalogs();
		const text = await buildInstructions(getDb(env), NOW);
		for (const rule of REGULATION) expect(text).toContain(rule.text);
		expect(text).toMatch(/2 cancelaciones/);
		expect(text).toMatch(/cancelación o cambio tardío/);
		expect(text).toContain(URGENCY_NOTICE);
		expect(text).toContain("lunes a viernes de 07:30 a 16:30");
		expect(text).toContain("Pabellón de Bienestar");
		expect(text).toContain("Medicina General: Lun–Vie 08:00–18:00");
		expect(text).toContain("Mesa de Partes Virtual");
	});
});
