import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppointmentsPage } from "../../src/react-app/pages/AppointmentsPage";
import { appointment, appointmentList, CANCELLED } from "./appointment-fixtures";
import { mockFetch, renderPage } from "./utils";

afterEach(() => vi.unstubAllGlobals());

function mockList(items = [appointment({ rescheduled: true }), CANCELLED]) {
	return mockFetch((url) => {
		if (!url.includes("/me/appointments")) return undefined;
		const params = new URL(url, "http://localhost").searchParams;
		const found = params.get("q") ? [] : items;
		// Los conteos no cambian con la búsqueda.
		return { status: 200, body: appointmentList(found, { counts: { all: items.length, scheduled: 1, attended: 3, cancelled: 1 } }) };
	});
}

describe("Mis Citas Médicas (CU-08)", () => {
	it("muestra los cuatro indicadores y las pestañas con conteo", async () => {
		mockList();
		renderPage(<AppointmentsPage />);
		const kpis = within(await screen.findByRole("group", { name: "Indicadores de mis citas" }));
		for (const label of ["Total registradas", "Próxima activa", "Atenciones del año", "Faltas / Sanciones"]) {
			expect(kpis.getByText(label)).toBeInTheDocument();
		}
		expect(screen.getByRole("tab", { name: /Todas.*2/ })).toHaveAttribute("aria-selected", "true");
		expect(screen.getByRole("tab", { name: /Atendidas.*3/ })).toBeInTheDocument();
		expect(screen.getByRole("link", { name: /Agendar Nueva Cita/ })).toHaveAttribute("href", "/horarios");
	});

	it("cada tarjeta muestra sus datos; la cancelada, fecha y motivo", async () => {
		mockList();
		renderPage(<AppointmentsPage />);
		const first = within(await screen.findByRole("article", { name: /C-2026-00001/ }));
		for (const text of [/Medicina General/, "Programada", "Reprogramada", /Carlos Mendoza Prueba/, "Consultorio 1", "11/01/2027", /08:00/, "Control general"]) {
			expect(first.getByText(text)).toBeInTheDocument();
		}
		expect(first.getByRole("link", { name: /Ver detalle/ })).toHaveAttribute("href", "/citas/cit-1");
		const cancelled = within(screen.getByRole("article", { name: /C-2026-00002/ }));
		expect(cancelled.getByText("Cancelada")).toBeInTheDocument();
		expect(cancelled.getByText(/14\/03\/2026/)).toBeInTheDocument();
		expect(cancelled.getByText(/Cruce con un examen parcial/)).toBeInTheDocument();
	});

	it("la reprogramación requerida muestra el motivo de la DBU", async () => {
		mockList([
			appointment({
				status: "reschedule_required",
				dbuReason: "Ausencia del profesional",
				actions: { ...appointment().actions, canPrintTicket: false, cancellationsThisCycle: 2 },
			}),
		]);
		renderPage(<AppointmentsPage />);
		const card = within(await screen.findByRole("article", { name: /C-2026-00001/ }));
		expect(card.getByText("Reprogramación requerida")).toBeInTheDocument();
		expect(card.getByText(/Ausencia del profesional/)).toBeInTheDocument();
		expect(card.getByRole("button", { name: "Reprogramar" })).toBeInTheDocument();
		// Cancelarla no es tardío ni cuenta para el límite (FR-012a).
		await userEvent.click(card.getByRole("button", { name: "Cancelar" }));
		expect(screen.queryByText(/tardía/i)).not.toBeInTheDocument();
		expect(screen.queryByText(/Ya registras/)).not.toBeInTheDocument();
	});

	it("las pestañas se recorren con el teclado y la búsqueda sin coincidencias lo explica", async () => {
		const fetchMock = mockList();
		renderPage(<AppointmentsPage />);
		(await screen.findByRole("tab", { name: /Todas/ })).focus();
		await userEvent.keyboard("{ArrowRight}");
		expect(screen.getByRole("tab", { name: /Programadas/ })).toHaveAttribute("aria-selected", "true");
		await userEvent.type(screen.getByLabelText("Buscar por médico o especialidad"), "zz");
		expect(await screen.findByText("No hay citas que coincidan")).toBeInTheDocument();
		expect(fetchMock.mock.calls.some(([url]) => String(url).includes("tab=scheduled"))).toBe(true);
	});

	it("marca la falta justificada sin mostrar ningún motivo (FR-007a)", async () => {
		mockList([appointment({ status: "no_show", justified: true })]);
		renderPage(<AppointmentsPage />);
		expect(await screen.findByText("Inasistencia justificada")).toBeInTheDocument();
	});

	it("sin citas ofrece agendar; muestra el reglamento y el aviso de urgencias", async () => {
		mockFetch(() => ({
			status: 200,
			body: appointmentList([], { counts: { all: 0, scheduled: 0, attended: 0, cancelled: 0 } }),
		}));
		renderPage(<AppointmentsPage />);
		expect(await screen.findByText("Todavía no tienes citas")).toBeInTheDocument();
		const regulation = within(screen.getByRole("region", { name: "Reglamento de Bienestar" }));
		for (const text of [/10 minutos/, /24 horas de anticipación/, /30 días/, /48 horas/]) {
			expect(regulation.getByText(text)).toBeInTheDocument();
		}
		expect(screen.getByText(/Tópico de Urgencias/)).toBeInTheDocument();
	});
});
