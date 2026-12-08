import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DispenseDialog } from "../../src/react-app/pages/admin/DispenseDialog";
import { mockFetch, renderPage } from "./utils";

afterEach(() => vi.unstubAllGlobals());

const PRESCRIPTION = {
	id: "rec-1",
	code: "R-2026-00001",
	issuedAt: Date.UTC(2026, 11, 8, 15),
	annulled: false,
	dispenseStatus: "partial",
	student: { fullName: "Ana Ficticia Ramos", studentCode: "20260001" },
	doctor: { fullName: "Mario Ficticio Rojas", licenseNumber: "12345" },
	items: [{ position: 1, name: "Paracetamol ficticio", presentation: "Tableta", prescribed: 10, delivered: 4, pending: 6, available: 40 }],
};

function setup(dispense: { status: number; body: unknown } = { status: 200, body: { ...PRESCRIPTION, dispenseStatus: "complete" } }) {
	const fetchMock = mockFetch((url) => {
		if (url.endsWith("/lookup")) return { status: 200, body: PRESCRIPTION };
		return url.endsWith("/dispense") ? dispense : undefined;
	});
	renderPage(<DispenseDialog onClose={() => undefined} />);
	const bodies = (suffix: string) =>
		fetchMock.mock.calls
			.filter(([url]) => String(url).endsWith(suffix))
			.map(([, init]) => JSON.parse(String(init!.body)) as Record<string, unknown>);
	return { bodies, user: userEvent.setup() };
}

async function openPrescription(user: ReturnType<typeof userEvent.setup>) {
	await user.type(screen.getByLabelText(/Código de receta/), "R-2026-00001");
	await user.type(screen.getByLabelText(/Código de estudiante/), "20260001");
	await user.click(screen.getByRole("button", { name: "Abrir receta" }));
	return within((await screen.findByText("Paracetamol ficticio")).closest("li")!);
}

describe("DispenseDialog (FR-019)", () => {
	it("pide los dos códigos y muestra recetado, entregado y pendiente", async () => {
		const { user, bodies } = setup();
		await user.click(screen.getByRole("button", { name: "Abrir receta" }));
		expect(bodies("/lookup")).toHaveLength(0);
		const item = await openPrescription(user);
		expect(bodies("/lookup")[0]).toEqual({ code: "R-2026-00001", studentCode: "20260001" });
		expect(item.getByText(/Recetado: 10 · Entregado: 4 · Pendiente: 6 · Disponible: 40/)).toBeInTheDocument();
		expect(screen.getByText("Dispensada parcialmente")).toBeInTheDocument();
	});

	it("registra la entrega una sola vez aunque se pulse dos veces", async () => {
		const { user, bodies } = setup();
		const item = await openPrescription(user);
		await user.type(item.getByLabelText("Entregar de Paracetamol ficticio"), "6");
		await user.dblClick(screen.getByRole("button", { name: "Registrar entrega" }));
		expect(await screen.findByText("Entrega registrada.")).toBeInTheDocument();
		expect(bodies("/dispense")).toHaveLength(1);
		expect(bodies("/dispense")[0]).toMatchObject({ code: "R-2026-00001", studentCode: "20260001", items: [{ position: 1, quantity: 6 }] });
		expect(screen.getByText("Dispensada")).toBeInTheDocument();
	});

	it("muestra el error de cada ítem", async () => {
		const { user } = setup({
			status: 409,
			body: { error: { code: "INSUFFICIENT_STOCK", message: "No hay stock suficiente.", fields: { "items.1": "Solo hay 2 disponibles." } } },
		});
		const item = await openPrescription(user);
		await user.type(item.getByLabelText("Entregar de Paracetamol ficticio"), "6");
		await user.click(screen.getByRole("button", { name: "Registrar entrega" }));
		expect(await item.findByText("Solo hay 2 disponibles.")).toBeInTheDocument();
		expect(screen.getByRole("alert")).toHaveTextContent("No hay stock suficiente.");
	});
});
