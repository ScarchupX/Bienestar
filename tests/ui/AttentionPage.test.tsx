/** Ficha de atención (CU-12; FR-008 a FR-016a). */
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AttentionPage } from "../../src/react-app/pages/AttentionPage";
import { CATALOGS, FORM, SESSION } from "./attention-fixtures";
import { mockFetch, renderRoutes } from "./utils";

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

type Draft = (body: Record<string, unknown>) => { status: number; body?: unknown };

const saved: Draft = () => ({ status: 200, body: { version: 1, updatedAt: Date.UTC(2026, 11, 8, 15, 7) } });

function open({ draft = saved, form = FORM }: { draft?: Draft; form?: typeof FORM } = {}) {
	const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
	const fetchMock = mockFetch((url, init) => {
		if (url.endsWith("/auth/session")) return { status: 200, body: SESSION };
		if (url.endsWith("/clinical-catalogs")) return { status: 200, body: CATALOGS };
		if (url.endsWith("/attention")) return { status: 200, body: form };
		if (url.endsWith("/draft")) return draft(JSON.parse(String(init.body)) as Record<string, unknown>);
		if (url.endsWith("/consultation")) return { status: 201, body: { consultationId: "k1", prescription: null, restCertificate: null } };
		return undefined;
	});
	const { router } = renderRoutes(
		[
			{ path: "/agenda/atencion/:appointmentId", element: <AttentionPage /> },
			{ path: "/agenda", element: <h1>Agenda</h1> },
			{ path: "/agenda/consultas/:id", element: <h1>Consulta registrada</h1> },
		],
		"/agenda/atencion/cit-1",
	);
	const calls = (suffix: string) =>
		fetchMock.mock.calls.filter(([url]) => String(url).endsWith(suffix)).map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);
	return { user, router, calls };
}

const symptoms = () => screen.findByRole("textbox", { name: /Relato cronológico/ });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("Registro de Atención", () => {
	it("muestra el médico, el estudiante y las seis secciones", async () => {
		open();
		await symptoms();
		for (const [index, title] of [
			"Constantes Vitales",
			"Motivo de Consulta y Síntomas",
			"Examen Físico",
			"Diagnóstico Médico",
			"Tratamiento",
			"Observaciones",
		].entries()) {
			expect(screen.getByRole("heading", { name: new RegExp(`^${index + 1}\\s*.*${title}`) })).toBeInTheDocument();
		}
		expect(screen.getByText("Ana Ficticia Ramos")).toBeInTheDocument();
		expect(screen.getByText(/HC-2026-0001/)).toBeInTheDocument();
		expect(await screen.findByText(/Mario Ficticio Rojas.*Medicina General/)).toBeInTheDocument();
		expect(screen.getByText(/Dolor de garganta ficticio/)).toBeInTheDocument();
	});

	it("busca el diagnóstico sin tildes y avisa cuando no hay coincidencias", async () => {
		const { user } = open();
		await symptoms();
		const search = screen.getByRole("combobox", { name: /Diagnóstico principal/ });
		await user.type(search, "INFECCION");
		await user.keyboard("{ArrowDown}{Enter}");
		expect(search).toHaveValue("N39.0 - Infección urinaria");
		await user.clear(search);
		await user.type(search, "zzz");
		expect(screen.getByText("Sin coincidencias en el catálogo")).toBeInTheDocument();
	});

	it("al guardar sin datos señala los faltantes y enfoca el primero", async () => {
		const { user, calls } = open();
		const first = await symptoms();
		await user.click(screen.getByRole("button", { name: "Guardar Consulta" }));
		expect(screen.getByRole("alert")).toHaveTextContent("Faltan completar síntomas u observaciones");
		expect(first).toHaveFocus();
		expect(first).toHaveAttribute("aria-invalid", "true");
		expect(calls("/consultation")).toEqual([]);
	});

	it("autoguarda a los 5 s del primer cambio, sin reiniciarse, y no usa el almacenamiento", async () => {
		const storage = vi.spyOn(Storage.prototype, "setItem");
		const { user, calls } = open();
		await user.type(await symptoms(), "Dolor");
		await wait(3000);
		await user.type(await symptoms(), " leve");
		expect(calls("/draft")).toHaveLength(0);
		await wait(2100);
		expect(calls("/draft")).toMatchObject([{ version: 0, content: { symptoms: "Dolor leve" } }]);
		expect(await screen.findByText(/Borrador guardado a las 10:07/)).toBeInTheDocument();
		expect(storage).not.toHaveBeenCalled();
	});

	it("sin conexión avisa, conserva el texto y advierte antes de salir", async () => {
		const { user, router } = open({ draft: () => ({ status: 500 }) });
		await user.type(await symptoms(), "Texto");
		await wait(5100);
		expect(await screen.findByText(/no está guardado/)).toBeInTheDocument();
		expect(await symptoms()).toHaveValue("Texto");
		await user.click(screen.getByRole("link", { name: /Volver a la agenda/ }));
		const dialog = within(screen.getByRole("dialog", { name: "Hay cambios sin guardar" }));
		await user.click(dialog.getByRole("button", { name: "Seguir aquí" }));
		expect(router.state.location.pathname).toBe("/agenda/atencion/cit-1");
	});

	it("recupera el borrador y avisa si hay una versión más nueva", async () => {
		const form = { ...FORM, draft: { content: { symptoms: "Del borrador" }, version: 4, updatedAt: Date.UTC(2026, 11, 8, 15) } };
		const { user, calls } = open({
			form,
			draft: () => ({ status: 409, body: { error: { code: "DRAFT_STALE", message: "Hay una versión más nueva del borrador." } } }),
		});
		const field = await symptoms();
		expect(field).toHaveValue("Del borrador");
		await user.type(field, "!");
		await wait(5100);
		expect(calls("/draft")).toMatchObject([{ version: 4 }]);
		expect(await screen.findByText(/versión más nueva/)).toBeInTheDocument();
	});

	it("guarda la consulta con la versión del borrador y la muestra", async () => {
		const { user, router, calls } = open();
		await user.type(await symptoms(), "Dolor");
		await user.type(screen.getByRole("combobox", { name: /Diagnóstico principal/ }), "farin");
		await user.keyboard("{ArrowDown}{Enter}");
		await user.selectOptions(screen.getByRole("combobox", { name: /Tipo de diagnóstico principal/ }), "definitive");
		await user.type(screen.getByRole("textbox", { name: /Indicaciones generales/ }), "Reposo");
		await wait(5100);
		await user.click(screen.getByRole("button", { name: "Guardar Consulta" }));
		expect(await screen.findByRole("heading", { name: "Consulta registrada" })).toBeInTheDocument();
		expect(router.state.location.pathname).toBe("/agenda/consultas/k1");
		expect(calls("/consultation")).toMatchObject([
			{ symptoms: "Dolor", observations: "Reposo", primaryDiagnosis: { code: "J02", type: "definitive" }, draftVersion: 1 },
		]);
	});

	it("arma la receta: sin vencidos ni repetidos, avisa stock bajo y exige indicaciones", async () => {
		const { user, calls } = open();
		await user.type(await symptoms(), "Dolor");
		await user.click(screen.getByRole("button", { name: "Agregar medicamento" }));
		const first = screen.getByRole("combobox", { name: /Medicamento 1/ });
		await user.type(first, "vencido");
		await user.keyboard("{ArrowDown}{Enter}");
		expect(screen.getByRole("option", { name: /vencido ficticio.*\(vencido\)/ })).toHaveAttribute("aria-disabled", "true");
		await user.clear(first);
		await user.type(first, "lorata");
		await user.keyboard("{ArrowDown}{Enter}");
		expect(screen.getByText(/Stock bajo/)).toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Agregar medicamento" }));
		await user.type(screen.getByRole("combobox", { name: /Medicamento 2/ }), "lorata");
		expect(screen.getByRole("option", { name: /ya está en la receta/ })).toHaveAttribute("aria-disabled", "true");
		await user.click(screen.getByRole("button", { name: "Quitar medicamento 2" }));
		expect(screen.queryByRole("combobox", { name: /Medicamento 2/ })).not.toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Guardar Consulta" }));
		expect(screen.getByRole("textbox", { name: /Indicaciones del tratamiento/ })).toHaveAttribute("aria-invalid", "true");
		expect(screen.getByRole("textbox", { name: /^Dosis/ })).toHaveAttribute("aria-invalid", "true");
		expect(calls("/consultation")).toEqual([]);
	});
});
