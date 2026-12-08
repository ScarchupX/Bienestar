/** Consulta guardada: detalle, receta complementaria y anulación (FR-019, FR-022a, FR-022b). */
import type { Consultation } from "@shared/clinical";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConsultationPage } from "../../src/react-app/pages/ConsultationPage";
import { CATALOGS } from "./attention-fixtures";
import { CONSULTATION, PRESCRIPTION } from "./clinical-fixtures";
import { mockFetch, renderRoutes } from "./utils";

afterEach(() => vi.unstubAllGlobals());

function open(consultation: Consultation = CONSULTATION) {
	const fetchMock = mockFetch((url, init) => {
		if (url.endsWith("/clinical-catalogs")) return { status: 200, body: CATALOGS };
		if (init.method === "POST") return { status: 201, body: PRESCRIPTION };
		if (url.endsWith("/doctor/consultations/k1")) return { status: 200, body: consultation };
		return undefined;
	});
	renderRoutes([{ path: "/agenda/consultas/:id", element: <ConsultationPage /> }], "/agenda/consultas/k1");
	const posts = () =>
		fetchMock.mock.calls
			.filter(([, init]) => init?.method === "POST")
			.map(([url, init]) => [String(url), JSON.parse(String(init?.body)) as unknown]);
	return posts;
}

describe("Consulta registrada", () => {
	it("muestra el contenido, la receta y la constancia con sus enlaces de impresión", async () => {
		open();
		expect(await screen.findByText("Síntoma ficticio")).toBeInTheDocument();
		expect(screen.getByText(/J02.*Faringitis aguda.*Definitivo/)).toBeInTheDocument();
		expect(screen.getByText(/Paracetamol ficticio/)).toBeInTheDocument();
		expect(screen.getByRole("link", { name: /Imprimir receta R-2026-00001/ })).toHaveAttribute("href", "/imprimir/receta/rec-1");
		expect(screen.getByRole("link", { name: /DM-2026-00001/ })).toHaveAttribute("href", "/imprimir/descanso/d1");
	});

	it("sin permisos no ofrece anular ni emitir", async () => {
		open({
			...CONSULTATION,
			prescriptions: [{ ...PRESCRIPTION, canAnnul: false }],
			actions: { canAddAddendum: false, canAddPrescription: false },
		});
		await screen.findByText("Síntoma ficticio");
		expect(screen.queryByRole("button", { name: /Anular/ })).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /complementaria/ })).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Agregar adenda" })).not.toBeInTheDocument();
	});

	it("agrega una adenda a la consulta propia", async () => {
		const posts = open();
		await userEvent.click(await screen.findByRole("button", { name: "Agregar adenda" }));
		await userEvent.click(screen.getByRole("button", { name: "Guardar adenda" }));
		expect(screen.getByText(/de 5 a 1000 caracteres/)).toBeInTheDocument();
		expect(posts()).toEqual([]);
		await userEvent.type(screen.getByRole("textbox", { name: /Texto de la adenda/ }), "Nota posterior ficticia");
		await userEvent.click(screen.getByRole("button", { name: "Guardar adenda" }));
		expect(await screen.findByText("Adenda agregada.")).toBeInTheDocument();
		expect(posts()).toEqual([["/api/v1/doctor/consultations/k1/addenda", { text: "Nota posterior ficticia" }]]);
	});

	it("anula con motivo", async () => {
		const posts = open();
		await userEvent.click(await screen.findByRole("button", { name: /Anular receta R-2026-00001/ }));
		const dialog = within(screen.getByRole("dialog", { name: "Anular receta" }));
		await userEvent.click(dialog.getByRole("button", { name: "Anular receta" }));
		expect(dialog.getByText(/de 5 a 200 caracteres/)).toBeInTheDocument();
		expect(posts()).toEqual([]);
		await userEvent.type(dialog.getByRole("textbox", { name: /Motivo/ }), "Dosis equivocada");
		await userEvent.click(dialog.getByRole("button", { name: "Anular receta" }));
		expect(await screen.findByText("Receta anulada.")).toBeInTheDocument();
		expect(posts()).toEqual([["/api/v1/doctor/prescriptions/rec-1/annul", { reason: "Dosis equivocada" }]]);
	});

	it("emite una complementaria y avisa si repite un medicamento vigente", async () => {
		const posts = open();
		await userEvent.click(await screen.findByRole("button", { name: "Emitir receta complementaria" }));
		const dialog = within(screen.getByRole("dialog", { name: "Receta complementaria" }));
		const search = await dialog.findByRole("combobox", { name: /Medicamento 1/ });
		await userEvent.type(search, "parace");
		await userEvent.keyboard("{ArrowDown}{Enter}");
		expect(dialog.getByText(/ya figura en otra receta vigente/)).toBeInTheDocument();
		for (const [label, value] of [
			["Dosis", "1 tableta"],
			["Frecuencia", "cada 12 horas"],
			["Duración", "2 días"],
			["Cantidad", "4"],
		] as const) {
			await userEvent.type(dialog.getByLabelText(new RegExp(`^${label}`)), value);
		}
		await userEvent.click(dialog.getByRole("button", { name: "Emitir receta" }));
		expect(await screen.findByText("Receta complementaria emitida.")).toBeInTheDocument();
		expect(posts()).toMatchObject([
			["/api/v1/doctor/consultations/k1/prescriptions", { items: [{ medicationId: "med-par", quantity: 4 }] }],
		]);
	});
});
