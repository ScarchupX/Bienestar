import { utcToLimaParts } from "@shared/datetime";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReportsSection } from "../../src/react-app/pages/admin/ReportsSection";
import { ReportPrintPage } from "../../src/react-app/pages/print/ReportPrintPage";
import { SESSION } from "./attention-fixtures";
import { mockFetch, renderPage, renderRoutes } from "./utils";

afterEach(() => vi.unstubAllGlobals());

const CATALOGS = {
	doctors: [{ id: "med-1", fullName: "Mario Ficticio Rojas", active: true, specialty: { id: "esp-1", name: "Medicina General" } }],
	rooms: [],
};

const APPOINTMENTS = {
	total: 1,
	byStatus: { scheduled: 0, attended: 1, cancelled: 0, no_show: 0, reschedule_required: 0 },
	bySpecialty: [{ name: "Medicina General", total: 1 }],
	byDoctor: [{ name: "Mario Ficticio Rojas", total: 1 }],
	rows: [{ code: "C-2026-00001", startsAt: Date.UTC(2026, 11, 8, 14), specialty: "Medicina General", doctor: "Mario Ficticio Rojas", status: "attended" }],
};

const EMPTY = {
	absences: { total: 0, pending: 0, countable: 0, justified: 0, untracked: 0 },
	penaltiesByStatus: { active: 0, completed: 0, revoked: 0 },
	students: 0,
	rows: [],
};

function mock() {
	return mockFetch((url) => {
		if (url.endsWith("/auth/session")) return { status: 200, body: SESSION };
		if (url.endsWith("/schedule-catalogs")) return { status: 200, body: CATALOGS };
		if (url.includes("/reports/appointments")) return { status: 200, body: APPOINTMENTS };
		if (url.includes("/reports/absences")) return { status: 200, body: EMPTY };
		return undefined;
	});
}

/** Primer y último día del mes en curso en Lima. */
function month() {
	const { date } = utcToLimaParts(Date.now());
	const [year, m] = date.split("-").map(Number);
	return { from: `${date.slice(0, 7)}-01`, to: new Date(Date.UTC(year!, m!, 0)).toISOString().slice(0, 10) };
}

describe("ReportsSection (FR-022 a FR-024)", () => {
	it("usa el mes en curso y muestra gráfico, tabla, CSV e impresión", async () => {
		const fetchMock = mock();
		renderPage(<ReportsSection />);
		const { from, to } = month();
		expect(screen.getByLabelText(/Desde/)).toHaveValue(from);
		expect(screen.getByLabelText(/Hasta/)).toHaveValue(to);

		const table = await screen.findByRole("table", { name: "Reporte de citas" });
		expect(within(table).getByText("C-2026-00001")).toBeInTheDocument();
		expect(within(screen.getByRole("list", { name: "Citas por especialidad" })).getByText("Medicina General")).toBeInTheDocument();
		expect(fetchMock.mock.calls.map(([url]) => String(url))).toContainEqual(
			expect.stringContaining(`/reports/appointments?from=${from}&to=${to}`),
		);
		expect(screen.getByRole("link", { name: "Exportar CSV" })).toHaveAttribute(
			"href",
			`/api/v1/admin/reports/appointments?from=${from}&to=${to}&format=csv`,
		);
		expect(screen.getByRole("link", { name: "Versión imprimible" })).toHaveAttribute(
			"href",
			`/imprimir/reporte/appointments?from=${from}&to=${to}`,
		);
	});

	it("aplica los filtros del reporte de citas", async () => {
		mock();
		const user = userEvent.setup();
		renderPage(<ReportsSection />);
		await screen.findByRole("option", { name: "Mario Ficticio Rojas" });
		await user.selectOptions(screen.getByLabelText("Médico"), "med-1");
		await user.selectOptions(screen.getByLabelText("Estado"), "attended");
		expect(screen.getByRole("link", { name: "Exportar CSV" }).getAttribute("href")).toContain("&doctorId=med-1&status=attended&format=csv");
	});

	it("avisa del periodo vacío y del rango inválido", async () => {
		mock();
		const user = userEvent.setup();
		renderPage(<ReportsSection />);
		await user.selectOptions(screen.getByLabelText("Reporte"), "absences");
		expect(await screen.findByText("No hay datos en este periodo")).toBeInTheDocument();

		const to = screen.getByLabelText(/Hasta/);
		await user.clear(to);
		await user.type(to, "2000-01-01");
		expect(to).toHaveAttribute("aria-invalid", "true");
		expect(screen.queryByRole("link", { name: "Exportar CSV" })).not.toBeInTheDocument();
	});
});

describe("ReportPrintPage (FR-024)", () => {
	it("lleva título, periodo, filtros, fecha y autor", async () => {
		mock();
		renderRoutes(
			[{ path: "/imprimir/reporte/:kind", element: <ReportPrintPage /> }],
			"/imprimir/reporte/appointments?from=2026-12-01&to=2026-12-31&doctorId=med-1",
		);
		expect(await screen.findByRole("heading", { level: 1, name: "Reporte de citas" })).toBeInTheDocument();
		expect(await screen.findByText("C-2026-00001")).toBeInTheDocument();
		expect(screen.getByText("Periodo: 01/12/2026 al 31/12/2026")).toBeInTheDocument();
		expect(await screen.findByText("Filtros: Médico: Mario Ficticio Rojas")).toBeInTheDocument();
		const author = `${SESSION.user.firstNames} ${SESSION.user.lastNames}`;
		expect(await screen.findByText(new RegExp(`Generado el [0-9]{2}/[0-9]{2}/[0-9]{4}.*por ${author}`))).toBeInTheDocument();
	});
});
