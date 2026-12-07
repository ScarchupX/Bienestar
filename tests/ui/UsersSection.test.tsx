import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UsersSection } from "../../src/react-app/pages/admin/UsersSection";
import { mockFetch, renderPage } from "./utils";

const fmt = (n: number) => new Intl.NumberFormat("es-PE").format(n);

const ROWS = [
	{
		id: "u1",
		fullName: "QUISPE HUAMÁN, JUAN CARLOS",
		initials: "QH",
		email: "juan.quispe.demo@unsch.edu.pe",
		dni: "70912384",
		code: "20190844",
		role: "student",
		roleLabel: "Estudiante",
		affiliation: { title: "Ingeniería de Sistemas", subtitle: "Facultad de Ingeniería de Minas, Geología y Civil" },
		status: "suspended",
		activationPending: false,
		version: 3,
	},
	{
		id: "u2",
		fullName: "MENDOZA ALANYA, ROSA CARMEN",
		initials: "MA",
		email: "rosa.mendoza.demo@unsch.edu.pe",
		dni: "41298412",
		code: "49210",
		role: "doctor",
		roleLabel: "Médico",
		affiliation: { title: "Medicina General", subtitle: "CMP 49210" },
		status: "active",
		activationPending: true,
		version: 1,
	},
];

function listBody(items: unknown[], total = 14892) {
	return {
		items,
		meta: { page: 1, pageSize: 10, total, totalPages: Math.max(1, Math.ceil(total / 10)) },
		counts: { all: total, student: total === 0 ? 0 : 14850, doctor: total === 0 ? 0 : 18, admin: total === 0 ? 0 : 24 },
	};
}

afterEach(() => {
	vi.unstubAllGlobals();
});

function setup() {
	const fetchMock = mockFetch((url) => {
		if (url.includes("/admin/users?")) {
			return { status: 200, body: url.includes("q=zzz") ? listBody([], 0) : listBody(ROWS) };
		}
		if (url.endsWith("/admin/catalogs")) return { status: 200, body: { specialties: [], schools: [] } };
		return undefined;
	});
	renderPage(<UsersSection />);
	return fetchMock;
}

describe("UsersSection (FR-028, FR-028a)", () => {
	it("muestra pestañas con conteos y la paginación con formato es-PE", async () => {
		setup();
		expect(await screen.findByRole("tab", { name: `Todos (${fmt(14892)})` })).toHaveAttribute("aria-selected", "true");
		expect(screen.getByRole("tab", { name: `Estudiantes (${fmt(14850)})` })).toBeInTheDocument();
		expect(screen.getByRole("tab", { name: "Médicos (18)" })).toBeInTheDocument();
		expect(screen.getByRole("tab", { name: "Administradores (24)" })).toBeInTheDocument();
		expect(screen.getByText(`Mostrando 1 a 10 de ${fmt(14892)} registros`)).toBeInTheDocument();
		expect(screen.getByText(`Página 1 de ${fmt(1490)}`)).toBeInTheDocument();
	});

	it("tiene las columnas del prototipo y el estado como texto", async () => {
		setup();
		await screen.findByText("QUISPE HUAMÁN, JUAN CARLOS");
		const table = screen.getByRole("table");
		const headers = within(table)
			.getAllByRole("columnheader")
			.map((th) => th.textContent);
		expect(headers).toEqual(["Nombre Completo", "DNI / Código UNSCH", "Rol Asignado", "Escuela / Especialidad", "Estado", "Acciones"]);
		const quispe = within(table).getByText("QUISPE HUAMÁN, JUAN CARLOS").closest("tr")!;
		expect(within(quispe).getByText("juan.quispe.demo@unsch.edu.pe")).toBeInTheDocument();
		expect(within(quispe).getByText("Suspendido")).toBeInTheDocument();
		const mendoza = within(table).getByText("MENDOZA ALANYA, ROSA CARMEN").closest("tr")!;
		expect(within(mendoza).getByText("Activo")).toBeInTheDocument();
		expect(within(mendoza).getByText("Activación pendiente")).toBeInTheDocument();
	});

	it("filtra por pestaña", async () => {
		const fetchMock = setup();
		await userEvent.click(await screen.findByRole("tab", { name: "Médicos (18)" }));
		expect(fetchMock.mock.calls.some(([url]) => String(url).includes("role=doctor"))).toBe(true);
	});

	it("una búsqueda sin resultados muestra 'Usuario no encontrado'", async () => {
		setup();
		await userEvent.type(await screen.findByRole("searchbox", { name: "Buscar por DNI, Código o Apellido" }), "zzz");
		expect(await screen.findByText("Usuario no encontrado")).toBeInTheDocument();
	});

	it("las acciones por fila son botones de ícono con nombre accesible", async () => {
		setup();
		await screen.findByText("QUISPE HUAMÁN, JUAN CARLOS");
		const table = screen.getByRole("table");
		const quispe = within(table).getByText("QUISPE HUAMÁN, JUAN CARLOS").closest("tr")!;
		expect(within(quispe).getByRole("button", { name: "Editar a QUISPE HUAMÁN, JUAN CARLOS" })).toBeInTheDocument();
		expect(within(quispe).getByRole("button", { name: "Activar a QUISPE HUAMÁN, JUAN CARLOS" })).toBeInTheDocument();
		expect(within(quispe).queryByRole("button", { name: /Reenviar activación/ })).not.toBeInTheDocument();
		const mendoza = within(table).getByText("MENDOZA ALANYA, ROSA CARMEN").closest("tr")!;
		expect(within(mendoza).getByRole("button", { name: "Suspender a MENDOZA ALANYA, ROSA CARMEN" })).toBeInTheDocument();
		expect(within(mendoza).getByRole("button", { name: "Reenviar activación a MENDOZA ALANYA, ROSA CARMEN" })).toBeInTheDocument();
		expect(within(mendoza).queryByRole("button", { name: /Enviar enlace de restablecimiento/ })).not.toBeInTheDocument();
	});
});
