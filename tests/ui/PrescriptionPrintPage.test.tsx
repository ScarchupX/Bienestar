/** Receta imprimible (FR-022b, FR-023). */
import type { PrintablePrescription } from "@shared/clinical";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PrescriptionPrintPage } from "../../src/react-app/pages/print/PrescriptionPrintPage";
import { SESSION } from "./attention-fixtures";
import { PRINTABLE } from "./clinical-fixtures";
import { mockFetch, renderRoutes } from "./utils";

afterEach(() => vi.unstubAllGlobals());

function open(body: PrintablePrescription) {
	mockFetch((url) => {
		if (url.endsWith("/auth/session")) return { status: 200, body: SESSION };
		if (url.endsWith("/doctor/prescriptions/rec-1")) return { status: 200, body };
		return undefined;
	});
	renderRoutes([{ path: "/imprimir/receta/:id", element: <PrescriptionPrintPage /> }], "/imprimir/receta/rec-1");
}

describe("Receta impresa", () => {
	it("lleva todos los datos y la leyenda sin firma digital", async () => {
		open({ ...PRINTABLE, kind: "complementary" });
		expect(await screen.findByText("R-2026-00001")).toBeInTheDocument();
		for (const text of [
			/Receta complementaria/,
			"08/12/2026",
			"Ana Ficticia Ramos",
			"20260001",
			"HC-2026-0001",
			"C-2026-00001",
			/Mario Ficticio Rojas/,
			"Medicina General",
			"CMP 12345",
			/Paracetamol ficticio/,
			/cada 8 horas/,
			/no lleva firma digital certificada/,
		]) {
			expect(screen.getByText(text)).toBeInTheDocument();
		}
		expect(screen.queryByText(/ANULADA/)).not.toBeInTheDocument();
		// Sin diagnóstico (feature 004, FR-019c).
		expect(screen.queryByText(/Diagnóstico/)).not.toBeInTheDocument();
	});

	it("una anulada se marca como no válida con motivo y fecha", async () => {
		open({ ...PRINTABLE, annulment: { at: Date.UTC(2026, 11, 9, 15), reason: "Dosis equivocada" } });
		expect(await screen.findByText("ANULADA – NO VÁLIDA")).toBeInTheDocument();
		expect(screen.getByText(/09\/12\/2026.*Dosis equivocada/)).toBeInTheDocument();
	});
});
