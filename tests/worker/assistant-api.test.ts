/** POST /me/assistant (contracts/assistant.openapi.yaml; feature 005, CU-19). */
import { env } from "cloudflare:workers";
import { limaDateOf } from "@shared/clinical";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch, createTestUser, json, loginAs } from "./helpers";

type Message = { role: "user" | "assistant"; content: string };

const question = (content: string): Message[] => [{ role: "user", content }];
const ask = (cookie: string | undefined, messages: Message[], bindings?: Record<string, unknown>) =>
	apiFetch("/me/assistant", { cookie, body: { messages }, env: bindings });
const errorCode = async (response: Response) => (await json<{ error: { code: string } }>(response)).error.code;

async function newStudent() {
	const user = await createTestUser();
	return { user, cookie: await loginAs(user) };
}

async function questionsUsed(userId: string): Promise<number> {
	const row = await env.DB.prepare("SELECT questions FROM uso_asistente WHERE usuario_id = ?")
		.bind(userId)
		.first<{ questions: number }>();
	return row?.questions ?? 0;
}

/** Asistente real activado con un binding de Workers AI falso. */
function realWith(result: () => unknown) {
	const run = vi.fn(async (_model: string, _input: Record<string, unknown>) => result());
	return { run, bindings: { ASSISTANT_ENABLED: "true", AI: { run } } };
}
const completion = (content: string) => ({ choices: [{ message: { content } }] });

afterEach(() => {
	vi.restoreAllMocks();
});

describe("acceso", () => {
	it("sin sesión → 401", async () => {
		expect((await ask(undefined, question("Hola"))).status).toBe(401);
	});

	it.each(["doctor", "admin"] as const)("el rol %s → 403", async (role) => {
		const cookie = await loginAs(await createTestUser({ role }));
		expect((await ask(cookie, question("Hola"))).status).toBe(403);
	});
});

describe("preguntar", () => {
	it("en modo simulado responde y descuenta una pregunta", async () => {
		const { cookie } = await newStudent();
		const response = await ask(cookie, question("¿Cómo cancelo una cita?"));
		expect(response.status).toBe(200);
		const body = await json<{ answer: string; remaining: number; simulated: boolean }>(response);
		expect(body.answer).toMatch(/^Modo simulado:/);
		expect(body).toMatchObject({ remaining: 19, simulated: true });
	});

	it.each([
		["en la pregunta nueva", question("Mi DNI es 12345678")],
		[
			"en un mensaje anterior",
			[
				{ role: "user", content: "Soy ana@unsch.edu.pe" },
				{ role: "assistant", content: "Hola" },
				{ role: "user", content: "¿Cómo reservo?" },
			] satisfies Message[],
		],
	])("rechaza datos personales %s sin descontar", async (_name, messages) => {
		const { user, cookie } = await newStudent();
		const response = await ask(cookie, messages);
		expect(response.status).toBe(400);
		expect(await errorCode(response)).toBe("ASSISTANT_PERSONAL_DATA");
		expect(await questionsUsed(user.id)).toBe(0);
	});

	it("una petición mal formada → VALIDATION_ERROR", async () => {
		const { cookie } = await newStudent();
		const response = await ask(cookie, []);
		expect(response.status).toBe(400);
		expect(await errorCode(response)).toBe("VALIDATION_ERROR");
	});

	it("después de 20 preguntas en el día → 429", async () => {
		const { user, cookie } = await newStudent();
		await env.DB.prepare("INSERT INTO uso_asistente (usuario_id, day, questions) VALUES (?, ?, 20)")
			.bind(user.id, limaDateOf(Date.now()))
			.run();
		const response = await ask(cookie, question("¿Cómo reservo?"));
		expect(response.status).toBe(429);
		expect(await errorCode(response)).toBe("ASSISTANT_LIMIT");
	});
});

describe("asistente real", () => {
	it("envía solo la información oficial y la conversación, sin guardar nada ni identificar al estudiante", async () => {
		const { user, cookie } = await newStudent();
		const ai = realWith(() => completion("  Ve a Mis Citas.  "));
		const messages = question("¿Cómo cancelo una cita?");
		const response = await ask(cookie, messages, ai.bindings);
		expect(await json(response)).toEqual({ answer: "Ve a Mis Citas.", remaining: 19, simulated: false });

		const [model, input] = ai.run.mock.calls[0]!;
		expect(model).toBe("@cf/google/gemma-4-26b-a4b-it");
		expect(Object.keys(input).sort()).toEqual(["chat_template_kwargs", "max_completion_tokens", "messages", "temperature"]);
		expect(input).toMatchObject({
			max_completion_tokens: 400,
			temperature: 0.2,
			chat_template_kwargs: { enable_thinking: false },
		});
		const [system, ...conversation] = input.messages as { role: string; content: string }[];
		expect(system!.role).toBe("system");
		expect(conversation).toEqual(messages);
		for (const secret of [user.email, user.dni, user.lastNames, user.id]) {
			expect(JSON.stringify(input)).not.toContain(secret);
		}
	});

	it("recorta una respuesta larga para que la siguiente pregunta siga siendo válida", async () => {
		const { cookie } = await newStudent();
		const response = await ask(cookie, question("¿Cómo reservo?"), realWith(() => completion("a".repeat(3000))).bindings);
		expect((await json<{ answer: string }>(response)).answer).toHaveLength(2000);
	});

	it.each([
		[
			"el servicio falla",
			realWith(() => {
				throw new Error("cupo agotado");
			}).bindings,
		],
		["la respuesta viene vacía", realWith(() => completion("  ")).bindings],
		["la respuesta no tiene la forma esperada", realWith(() => ({})).bindings],
		["no está el binding", { ASSISTANT_ENABLED: "true", AI: undefined }],
	])("si %s → 503 sin descontar", async (_name, bindings) => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const { user, cookie } = await newStudent();
		const response = await ask(cookie, question("¿Cómo reservo?"), bindings);
		expect(response.status).toBe(503);
		expect(await errorCode(response)).toBe("ASSISTANT_UNAVAILABLE");
		expect(await questionsUsed(user.id)).toBe(0);
	});

	it("el texto no queda en la base ni en los registros, tampoco al fallar (FR-019b)", async () => {
		const spies = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
			vi.spyOn(console, method).mockImplementation(() => {}),
		);
		const { cookie } = await newStudent();
		await ask(cookie, question("zanahoria morada"));
		await ask(
			cookie,
			question("zanahoria morada"),
			realWith(() => {
				throw new Error("no se pudo procesar: zanahoria morada");
			}).bindings,
		);

		const logged = spies.flatMap((spy) => spy.mock.calls).map((call) => call.map(String).join(" "));
		expect(logged.join("\n")).not.toContain("zanahoria");
		const { results: tables } = await env.DB.prepare(
			"SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_cf%' ESCAPE '\\'",
		).all<{ name: string }>();
		for (const { name } of tables) {
			const { results } = await env.DB.prepare(`SELECT * FROM "${name}"`).all();
			expect(JSON.stringify(results), name).not.toContain("zanahoria");
		}
	});
});
