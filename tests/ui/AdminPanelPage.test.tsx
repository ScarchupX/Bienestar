import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminPanelPage } from "../../src/react-app/pages/AdminPanelPage";
import { mockFetch, renderRoutes } from "./utils";

afterEach(() => vi.unstubAllGlobals());

const DASHBOARD = { students: 1250, doctors: { active: 8, onShiftToday: 5 }, today: { total: 42, attended: 28, pending: 14 }, pharmacyAlerts: 3 };

function setup() {
	// jsdom no implementa el desplazamiento a la sección.
	Element.prototype.scrollIntoView = vi.fn();
	mockFetch((url) => (url.endsWith("/admin/dashboard") ? { status: 200, body: DASHBOARD } : undefined));
	renderRoutes([{ path: "/admin", element: <AdminPanelPage /> }], "/admin");
	return userEvent.setup();
}

const card = (label: string) => within(screen.getByText(label).closest("div")!.parentElement!);

describe("AdminPanelPage (FR-021)", () => {
	it("muestra las cuatro tarjetas", async () => {
		setup();
		await screen.findByText("1250");
		expect(card("Población estudiantil").getByText("1250")).toBeInTheDocument();
		expect(card("Cuerpo médico activo").getByText("8")).toBeInTheDocument();
		expect(card("Cuerpo médico activo").getByText("5 atienden hoy")).toBeInTheDocument();
		expect(card("Demanda del día").getByText("42")).toBeInTheDocument();
		expect(card("Demanda del día").getByText("28 atendidas · 14 pendientes")).toBeInTheDocument();
		expect(card("Alertas de farmacia").getByText("3")).toBeInTheDocument();
	});

	it("«Ver ítems» lleva a la farmacia filtrada por alertas", async () => {
		const user = setup();
		await user.click(await screen.findByRole("link", { name: "Ver ítems" }));
		expect(screen.getByRole("checkbox", { name: "Solo con alertas" })).toBeChecked();
		expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
	});

	it("el índice enlaza cada sección", () => {
		setup();
		const index = within(screen.getByRole("navigation", { name: "Secciones del panel" }));
		expect(index.getByRole("link", { name: "Control de Penalidades" })).toHaveAttribute("href", "#penalidades");
		expect(index.getByRole("link", { name: "Farmacia e Inventario" })).toHaveAttribute("href", "#farmacia");
		expect(index.getByRole("link", { name: "Reportes" })).toHaveAttribute("href", "#reportes");
	});
});
