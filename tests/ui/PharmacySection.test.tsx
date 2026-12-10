import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { limaToUtc } from "../../src/shared/datetime";
import { PharmacySection } from "../../src/react-app/pages/admin/PharmacySection";
import { mockFetch, renderRoutes } from "./utils";

afterEach(() => vi.unstubAllGlobals());

const MEDICATION = {
	id: "med-1",
	code: "MED-001",
	name: "Paracetamol ficticio",
	presentation: "Tableta",
	minStock: 20,
	version: 3,
	available: 12,
	lowStock: true,
	lots: [
		{ id: "lot-old", number: "V-1", quantity: 4, expiresAt: limaToUtc("2026-01-02"), expiringSoon: false, expired: true },
		{ id: "lot-soon", number: "P-2", quantity: 12, expiresAt: limaToUtc("2027-01-02"), expiringSoon: true, expired: false },
	],
};

const meta = { page: 1, pageSize: 10, total: 1, totalPages: 1 };

function setup(path = "/") {
	const fetchMock = mockFetch((url, init) => {
		if (url.includes("/kardex")) {
			const entry = { createdAt: limaToUtc("2026-03-01", 600), type: "writeoff", lotNumber: "V-1", quantity: -2, balance: 16, reference: "Empaque dañado", actor: "Admin Ficticio" };
			return { status: 200, body: { items: [entry], meta } };
		}
		if (init.method === "PUT") return { status: 409, body: { error: { code: "MEDICATION_CHANGED", message: "Otra persona editó este medicamento. Recarga la lista." } } };
		if (init.method === "POST") return { status: 201, body: MEDICATION };
		if (url.includes("/admin/medications")) return { status: 200, body: { items: [MEDICATION], meta } };
		return undefined;
	});
	renderRoutes([{ path: "/", element: <PharmacySection /> }], path);
	const urls = () => fetchMock.mock.calls.map(([url]) => String(url));
	const sent = (method: string) =>
		fetchMock.mock.calls
			.filter(([, init]) => init?.method === method)
			.map(([url, init]) => ({ url: String(url), body: JSON.parse(String(init!.body)) as Record<string, unknown> }));
	return { urls, sent, user: userEvent.setup() };
}

const card = async () => (await screen.findByText("Paracetamol ficticio")).closest("li")!;

describe("PharmacySection (FR-015 a FR-018, FR-020)", () => {
	it("muestra los lotes y las alertas con texto", async () => {
		setup();
		const item = within(await card());
		expect(item.getByText("Stock mínimo")).toBeInTheDocument();
		expect(item.getByText("Por vencer")).toBeInTheDocument();
		expect(item.getByText("Vencido")).toBeInTheDocument();
		expect(item.getByText(/Lote V-1/)).toHaveTextContent("vence el 01/01/2026");
	});

	it("busca, filtra por alerta y respeta el filtro de la dirección", async () => {
		const { user, urls } = setup();
		await card();
		await user.type(screen.getByLabelText("Buscar por código o nombre"), "para");
		await user.click(screen.getByLabelText("Solo con alertas"));
		await screen.findByText("Paracetamol ficticio");
		expect(urls().at(-1)).toContain("q=para");
		expect(urls().at(-1)).toContain("alert=true");
	});

	it("abre con el filtro de alertas desde el panel", async () => {
		const { urls } = setup("/?alertas=1");
		await card();
		expect(screen.getByLabelText("Solo con alertas")).toBeChecked();
		expect(urls()[0]).toContain("alert=true");
	});

	it("ingresa un lote y da de baja otro con motivo", async () => {
		const { user, sent } = setup();
		await user.click(within(await card()).getByRole("button", { name: "Ingresar lote" }));
		const dialog = within(screen.getByRole("dialog"));
		await user.type(dialog.getByLabelText(/Número de lote/), "N-3");
		await user.type(dialog.getByLabelText(/Cantidad/), "30");
		await user.type(dialog.getByLabelText(/Fecha de vencimiento/), "2099-05-01");
		await user.click(dialog.getByRole("button", { name: "Registrar ingreso" }));
		expect(await screen.findByText("Lote registrado.")).toBeInTheDocument();
		expect(sent("POST")[0]!.body).toMatchObject({ number: "N-3", quantity: 30, expiresOn: "2099-05-01" });

		await user.click(within(await card()).getByRole("button", { name: "Dar de baja el lote V-1" }));
		const writeoff = within(screen.getByRole("dialog"));
		await user.click(writeoff.getByRole("button", { name: "Confirmar baja" }));
		expect(writeoff.getByText(/Indica el motivo de la baja/)).toBeInTheDocument();
		await user.type(writeoff.getByLabelText(/Motivo/), "Lote vencido");
		await user.click(writeoff.getByRole("button", { name: "Confirmar baja" }));
		expect(await screen.findByText("Lote dado de baja.")).toBeInTheDocument();
		expect(sent("POST")[1]!.url).toContain("/admin/lots/lot-old/writeoff");
	});

	it("avisa si otra persona editó el medicamento y vuelve a pedir la lista", async () => {
		const { user, sent, urls } = setup();
		await user.click(within(await card()).getByRole("button", { name: "Editar" }));
		const requests = urls().length;
		await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Guardar" }));
		expect(await screen.findByText("Otra persona editó este medicamento. Recarga la lista.")).toBeInTheDocument();
		expect(sent("PUT")[0]!.body).toMatchObject({ version: 3, minStock: 20 });
		await vi.waitFor(() => expect(urls().length).toBeGreaterThan(requests + 1));
	});

	it("abre el kardex con su descarga CSV", async () => {
		const { user } = setup();
		await user.click(within(await card()).getByRole("button", { name: "Kardex" }));
		const dialog = within(screen.getByRole("dialog"));
		expect(await dialog.findByText("Empaque dañado")).toBeInTheDocument();
		expect(dialog.getByText("Baja")).toBeInTheDocument();
		expect(dialog.getByRole("link", { name: "Descargar CSV" })).toHaveAttribute("href", "/api/v1/admin/medications/med-1/kardex?format=csv");
	});
});
