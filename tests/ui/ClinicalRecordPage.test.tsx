/** Expediente Clínico & Farmacología del estudiante (FR-027, FR-030, FR-031). */
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ClinicalRecordPage } from "../../src/react-app/pages/ClinicalRecordPage";
import { PRESCRIPTION } from "./clinical-fixtures";
import { RECORD } from "./record-fixtures";
import { mockFetch, renderRoutes } from "./utils";

afterEach(() => vi.unstubAllGlobals());

function open(path: string, record = RECORD) {
	mockFetch((url) => {
		if (url.includes("/me/clinical-record")) return { status: 200, body: record };
		if (url.endsWith("/me/prescriptions")) return { status: 200, body: { items: [{ ...PRESCRIPTION, canAnnul: false }] } };
		return undefined;
	});
	return renderRoutes(
		[
			{ path: "/historial", element: <ClinicalRecordPage tab="consultations" /> },
			{ path: "/recetas", element: <ClinicalRecordPage tab="prescriptions" /> },
		],
		path,
	);
}

describe("Expediente Clínico & Farmacología", () => {
	it("muestra la tarjeta, los antecedentes y las dos pestañas con su conteo", async () => {
		open("/historial");
		expect(await screen.findByText("HC-2026-0001")).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "Expediente Clínico & Farmacología" })).toBeInTheDocument();
		expect(screen.getByRole("tab", { name: /Historial de Consultas.*1/ })).toHaveAttribute("aria-selected", "true");
		expect(screen.getByRole("tab", { name: /Recetas y Farmacia.*1/ })).toBeInTheDocument();
		expect(screen.getByText("O+")).toBeInTheDocument();
		expect(screen.getAllByText("No registrado")).toHaveLength(3);
	});

	it("despliega una atención con el teclado y muestra sus marcas", async () => {
		open("/historial");
		const toggle = await screen.findByRole("button", { name: /Medicina General.*Mario Ficticio Rojas/ });
		expect(toggle).toHaveAttribute("aria-expanded", "false");
		expect(screen.getByText("Registro tardío")).toBeInTheDocument();
		expect(screen.getByText("Descanso médico")).toBeInTheDocument();
		toggle.focus();
		await userEvent.keyboard("{Enter}");
		expect(toggle).toHaveAttribute("aria-expanded", "true");
		expect(screen.getByText("Síntoma ficticio")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /Anular/ })).not.toBeInTheDocument();
	});

	it("/recetas abre la segunda pestaña y cambiar de pestaña cambia la dirección", async () => {
		const { router } = open("/recetas");
		expect(await screen.findByRole("link", { name: /Imprimir receta R-2026-00001/ })).toBeInTheDocument();
		expect(screen.getByRole("tab", { name: /Recetas y Farmacia/ })).toHaveAttribute("aria-selected", "true");
		await userEvent.click(screen.getByRole("tab", { name: /Historial de Consultas/ }));
		expect(router.state.location.pathname).toBe("/historial");
	});

	it("sin atenciones lo explica", async () => {
		open("/historial", {
			...RECORD,
			counts: { consultations: 0, prescriptions: 0 },
			consultations: [],
			meta: { ...RECORD.meta, total: 0 },
		});
		expect(await screen.findByText("Todavía no tienes atenciones registradas")).toBeInTheDocument();
	});
});
