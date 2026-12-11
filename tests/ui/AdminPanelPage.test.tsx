import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminPanelPage } from "../../src/react-app/pages/AdminPanelPage";
import { mockFetch, renderRoutes } from "./utils";

afterEach(() => vi.unstubAllGlobals());

const DASHBOARD = { students: 1250, doctors: { active: 8, onShiftToday: 5 }, today: { total: 42, attended: 28, pending: 14 }, pharmacyAlerts: 3 };

function setup(path = "/admin") {
	mockFetch((url) => (url.endsWith("/admin/dashboard") ? { status: 200, body: DASHBOARD } : undefined));
	return renderRoutes(
		[
			{ path: "/admin", element: <AdminPanelPage /> },
			{ path: "/admin/:section", element: <p>Página de la sección</p> },
		],
		path,
	);
}

const card = (label: string) => within(screen.getByText(label).closest("div")!.parentElement!);

describe("AdminPanelPage (FR-021; feature 005: FR-008, FR-011)", () => {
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

	it("no tiene tablas, formularios ni índice de secciones", async () => {
		setup();
		await screen.findByText("1250");
		for (const role of ["table", "textbox", "searchbox", "combobox", "checkbox", "button", "navigation"]) {
			expect(screen.queryByRole(role)).not.toBeInTheDocument();
		}
	});

	it("«Ver ítems» lleva a la farmacia filtrada por alertas", async () => {
		setup();
		expect(await screen.findByRole("link", { name: "Ver ítems" })).toHaveAttribute("href", "/admin/farmacia?alertas=1");
	});

	it.each([
		["/admin#usuarios", "/admin/usuarios"],
		["/admin#horarios", "/admin/horarios"],
		["/admin#correo-simulado", "/admin/correo"],
		["/admin#penalidades", "/admin/penalidades"],
		["/admin?alertas=1#farmacia", "/admin/farmacia?alertas=1"],
		["/admin#reportes", "/admin/reportes"],
	])("la dirección antigua %s abre %s", async (from, to) => {
		const { router } = setup(from);
		expect(await screen.findByText("Página de la sección")).toBeInTheDocument();
		expect(router.state.location.pathname + router.state.location.search).toBe(to);
	});
});
