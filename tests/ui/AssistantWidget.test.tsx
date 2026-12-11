/** Ventana del asistente virtual (feature 005, CU-19; FR-016, FR-019a, FR-020). */
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AssistantWidget } from "../../src/react-app/components/AssistantWidget";
import { mockFetch, renderPage } from "./utils";

function answering() {
	let count = 0;
	return mockFetch((url) => {
		if (!url.endsWith("/me/assistant")) return undefined;
		count += 1;
		return { status: 200, body: { answer: `Respuesta ficticia ${count}`, remaining: 20 - count, simulated: true } };
	});
}

async function openAssistant() {
	const user = userEvent.setup();
	renderPage(<AssistantWidget />);
	await user.click(screen.getByRole("button", { name: "Asistente" }));
	const dialog = within(screen.getByRole("dialog", { name: "Asistente virtual" }));
	const field = dialog.getByRole("textbox", { name: "Tu pregunta" });
	const send = async (text: string) => {
		await user.clear(field);
		if (text) await user.type(field, text);
		await user.click(dialog.getByRole("button", { name: "Enviar" }));
	};
	return { user, dialog, field, send };
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("Asistente virtual", () => {
	it("muestra el aviso de uso antes de la primera pregunta", async () => {
		answering();
		await openAssistant();
		const dialog = screen.getByRole("dialog");
		expect(dialog).toHaveTextContent(/inteligencia artificial/i);
		expect(dialog).toHaveTextContent(/puede equivocarse/i);
		expect(dialog).toHaveTextContent(/no escribas datos personales ni de salud/i);
	});

	it("muestra la pregunta y la respuesta, y vacía el campo", async () => {
		answering();
		const { dialog, field, send } = await openAssistant();
		await send("¿Cómo cancelo una cita?");
		expect(await dialog.findByText("Respuesta ficticia 1")).toBeInTheDocument();
		expect(dialog.getByText("¿Cómo cancelo una cita?")).toBeInTheDocument();
		expect(field).toHaveValue("");
		expect(field).toHaveAttribute("maxLength", "300");
	});

	it("envía como máximo los 6 últimos mensajes, empezando por uno del estudiante", async () => {
		const fetch = answering();
		const { dialog, send } = await openAssistant();
		for (const n of [1, 2, 3, 4]) {
			await send(`Pregunta ${"abcd"[n - 1]}`);
			await dialog.findByText(`Respuesta ficticia ${n}`);
		}
		const { messages } = JSON.parse(String(fetch.mock.calls.at(-1)![1]!.body)) as {
			messages: { role: string; content: string }[];
		};
		expect(messages.length).toBeLessThanOrEqual(6);
		expect(messages[0]!.role).toBe("user");
		expect(messages.at(-1)).toEqual({ role: "user", content: "Pregunta d" });
	});

	it("no envía una pregunta vacía y lo explica", async () => {
		const fetch = answering();
		const { dialog, send } = await openAssistant();
		await send("");
		expect(dialog.getByText("Escribe tu pregunta.")).toBeInTheDocument();
		expect(fetch).not.toHaveBeenCalled();
	});

	it("con un dato personal no envía nada, pide borrarlo y conserva el texto", async () => {
		const fetch = answering();
		const { dialog, field, send } = await openAssistant();
		await send("Mi DNI es 12345678");
		expect(dialog.getByText(/Borra los datos personales/)).toBeInTheDocument();
		expect(field).toHaveValue("Mi DNI es 12345678");
		expect(fetch).not.toHaveBeenCalled();
	});

	it.each([
		[429, "ASSISTANT_LIMIT", "Llegaste a las 20 preguntas de hoy. Podrás preguntar de nuevo mañana."],
		[503, "ASSISTANT_UNAVAILABLE", "El asistente no está disponible por el momento."],
	])("ante un error %i muestra el mensaje y conserva lo escrito", async (status, code, message) => {
		mockFetch(() => ({ status, body: { error: { code, message } } }));
		const { dialog, field, send } = await openAssistant();
		await send("¿Cómo reservo?");
		expect(await dialog.findByText(message)).toBeInTheDocument();
		expect(field).toHaveValue("¿Cómo reservo?");
	});

	it("Escape cierra, el foco vuelve al botón y la conversación se mantiene al reabrir", async () => {
		answering();
		const { user, dialog, send } = await openAssistant();
		await send("¿Cómo reservo?");
		await dialog.findByText("Respuesta ficticia 1");
		await user.keyboard("{Escape}");
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		const button = screen.getByRole("button", { name: "Asistente" });
		expect(button).toHaveFocus();
		await user.click(button);
		expect(screen.getByText("Respuesta ficticia 1")).toBeInTheDocument();
	});
});
