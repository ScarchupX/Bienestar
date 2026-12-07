import { MENU_BY_ROLE, ROLE_LABELS, ROLES } from "@shared/roles";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { Sidebar } from "../../src/react-app/layout/Sidebar";

const EXPECTED: Record<(typeof ROLES)[number], string[]> = {
	student: ["Inicio", "Mis Citas", "Horarios Disponibles", "Historial Clínico", "Recetas Médicas", "Mi Perfil"],
	doctor: ["Inicio", "Agenda de Citas", "Historial Clínico", "Mi Perfil"],
	admin: ["Inicio", "Panel Administrativo", "Mi Perfil"],
};

describe.each(ROLES)("Sidebar del rol %s (FR-011)", (role) => {
	function renderSidebar() {
		render(
			<MemoryRouter>
				<Sidebar items={MENU_BY_ROLE[role]} roleLabel={ROLE_LABELS[role]} version="0.1.0" />
			</MemoryRouter>,
		);
		return within(screen.getByRole("navigation", { name: "Menú principal" }));
	}

	it("muestra exactamente su menú, en orden", () => {
		const nav = renderSidebar();
		const labels = nav.getAllByRole("listitem").map((item) => item.textContent?.replace("Próximamente", "").trim());
		expect(labels).toEqual(EXPECTED[role]);
	});

	it("los ítems no disponibles dicen 'Próximamente', tienen aria-disabled y no son enlaces", () => {
		const nav = renderSidebar();
		for (const item of MENU_BY_ROLE[role]) {
			if (item.available) {
				expect(nav.getByRole("link", { name: item.label })).toHaveAttribute("href", item.path);
			} else {
				expect(nav.queryByRole("link", { name: new RegExp(item.label) })).not.toBeInTheDocument();
				const entry = nav.getByText(item.label).closest("[aria-disabled]");
				expect(entry).toHaveAttribute("aria-disabled", "true");
				expect(entry).toHaveTextContent("Próximamente");
			}
		}
	});

	it("muestra el rol activo en solo lectura", () => {
		renderSidebar();
		expect(screen.getByText(ROLE_LABELS[role])).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /Estudiante|Médico|Admin/ })).not.toBeInTheDocument();
	});
});
