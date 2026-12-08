/** Constancia de descanso imprimible (FR-023a). */
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CertificatePrintPage } from "../../src/react-app/pages/print/CertificatePrintPage";
import { SESSION } from "./attention-fixtures";
import { mockFetch, renderRoutes } from "./utils";

afterEach(() => vi.unstubAllGlobals());

describe("Constancia de descanso médico", () => {
	it("muestra código, estudiante, vigencia, médico y la leyenda, sin diagnóstico", async () => {
		const start = Date.UTC(2026, 11, 8, 15);
		mockFetch((url) => {
			if (url.endsWith("/auth/session")) return { status: 200, body: SESSION };
			if (url.endsWith("/doctor/rest-certificates/d1"))
				return {
					status: 200,
					body: {
						id: "d1",
						code: "DM-2026-00001",
						issuedAt: start,
						startsAt: start,
						endsAt: start + 86_400_000,
						student: { fullName: "Ana Ficticia Ramos", studentCode: "20260001" },
						doctor: { fullName: "Mario Ficticio Rojas", specialty: "Medicina General", licenseNumber: "12345" },
					},
				};
			return undefined;
		});
		renderRoutes([{ path: "/imprimir/descanso/:id", element: <CertificatePrintPage /> }], "/imprimir/descanso/d1");
		expect(await screen.findByText("DM-2026-00001")).toBeInTheDocument();
		for (const text of [/Ana Ficticia Ramos/, /20260001/, /08\/12\/2026 10:00/, /09\/12\/2026 10:00/, /Mario Ficticio Rojas/, /CMP 12345/]) {
			expect(screen.getByText(text)).toBeInTheDocument();
		}
		expect(screen.getByText(/no lleva firma digital certificada/)).toBeInTheDocument();
		expect(screen.queryByText(/diagnóstico/i)).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Imprimir" })).toBeInTheDocument();
	});
});
