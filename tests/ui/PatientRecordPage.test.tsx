/** Pacientes del médico, su historial y el panel desde la ficha (FR-027, FR-028). */
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AttentionPage } from "../../src/react-app/pages/AttentionPage";
import { PatientRecordPage } from "../../src/react-app/pages/PatientRecordPage";
import { PatientSearchPage } from "../../src/react-app/pages/PatientSearchPage";
import { CATALOGS, FORM, SESSION } from "./attention-fixtures";
import { RECORD } from "./record-fixtures";
import { mockFetch, renderRoutes } from "./utils";

afterEach(() => vi.unstubAllGlobals());

function open(path: string) {
	const fetchMock = mockFetch((url) => {
		if (url.endsWith("/auth/session")) return { status: 200, body: SESSION };
		if (url.endsWith("/clinical-catalogs")) return { status: 200, body: CATALOGS };
		if (url.endsWith("/attention")) return { status: 200, body: FORM };
		if (url.includes("/doctor/patients/est-1/record")) return { status: 200, body: RECORD };
		if (url.includes("/doctor/patients?")) return { status: 200, body: { items: url.includes("zz") ? [] : [RECORD.patient] } };
		return undefined;
	});
	renderRoutes(
		[
			{ path: "/historial", element: <PatientSearchPage /> },
			{ path: "/historial/:studentId", element: <PatientRecordPage /> },
			{ path: "/agenda/atencion/:appointmentId", element: <AttentionPage /> },
		],
		path,
	);
	return fetchMock;
}

describe("Historial de mis pacientes", () => {
	it("busca al dejar de escribir y abre el historial", async () => {
		const fetchMock = open("/historial");
		await userEvent.type(screen.getByRole("searchbox", { name: /Nombre, apellidos o código/ }), "ramos");
		// Una sola consulta por lo escrito, no una por letra.
		const searches = () => fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.includes("q=r"));
		await vi.waitFor(() => expect(searches()).toEqual(["/api/v1/doctor/patients?q=ramos"]));
		await userEvent.click(await screen.findByRole("link", { name: /Ana Ficticia Ramos/ }));
		expect(await screen.findByText("HC-2026-0001")).toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: /Medicina General/ }));
		expect(screen.getByText("Síntoma ficticio")).toBeInTheDocument();
	});

	it("avisa cuando no encuentra pacientes", async () => {
		open("/historial");
		await userEvent.type(screen.getByRole("searchbox"), "zz");
		expect(await screen.findByText("No hay pacientes que coincidan")).toBeInTheDocument();
	});

	it("desde la ficha se ve en un panel sin perder lo escrito", async () => {
		open("/agenda/atencion/cit-1");
		const symptoms = await screen.findByRole("textbox", { name: /Relato cronológico/ });
		await userEvent.type(symptoms, "Texto en curso");
		await userEvent.click(screen.getByRole("button", { name: "Ver Historial Clínico" }));
		const dialog = within(screen.getByRole("dialog", { name: "Historial Clínico" }));
		expect(await dialog.findByText("HC-2026-0001")).toBeInTheDocument();
		await userEvent.click(dialog.getByRole("button", { name: "Cerrar" }));
		expect(symptoms).toBeInTheDocument();
		expect(symptoms).toHaveValue("Texto en curso");
	});
});

describe("Antecedentes del paciente", () => {
	function openRecord(put: { status: number; body: unknown }) {
		const fetchMock = mockFetch((url, init) => {
			if (url.endsWith("/auth/session")) return { status: 200, body: SESSION };
			if (init.method === "PUT") return put;
			if (url.includes("/record")) {
				const antecedents = { ...RECORD.antecedents, updatedAt: Date.UTC(2026, 11, 8, 15), updatedByName: "Mario Ficticio Rojas" };
				return { status: 200, body: { ...RECORD, antecedents } };
			}
			return undefined;
		});
		renderRoutes([{ path: "/historial/:studentId", element: <PatientRecordPage /> }], "/historial/est-1");
		return () => fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT").map(([, init]) => JSON.parse(String(init?.body)) as unknown);
	}

	async function edit() {
		await userEvent.click(await screen.findByRole("button", { name: "Editar antecedentes" }));
		const dialog = within(screen.getByRole("dialog", { name: "Antecedentes del paciente" }));
		await userEvent.selectOptions(dialog.getByRole("combobox", { name: "Grupo sanguíneo" }), "A-");
		await userEvent.type(dialog.getByRole("textbox", { name: "Alergias" }), "Alergia ficticia");
		await userEvent.click(dialog.getByRole("button", { name: "Guardar" }));
		return dialog;
	}

	it("se editan con etiquetas y muestran quién los actualizó", async () => {
		const puts = openRecord({ status: 200, body: RECORD.antecedents });
		expect(await screen.findByText(/Actualizado por Mario Ficticio Rojas el 08\/12\/2026/)).toBeInTheDocument();
		await edit();
		expect(await screen.findByText("Antecedentes actualizados.")).toBeInTheDocument();
		expect(puts()).toEqual([
			{
				bloodType: "A-",
				allergies: "Alergia ficticia",
				clinicalRisk: null,
				riskNote: null,
				vaccination: null,
				vaccinationNote: null,
				version: 1,
			},
		]);
	});

	it("avisa del conflicto sin cerrar el formulario", async () => {
		const message = "Los antecedentes cambiaron. Revísalos antes de guardar.";
		openRecord({ status: 409, body: { error: { code: "ANTECEDENTS_CHANGED", message } } });
		const dialog = await edit();
		expect(await dialog.findByRole("alert")).toHaveTextContent(message);
	});
});
