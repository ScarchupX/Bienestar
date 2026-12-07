import { addLimaDays, limaToUtc, limaWeekStart, utcToLimaParts } from "@shared/datetime";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BookingPage } from "../../src/react-app/pages/BookingPage";
import { AVAILABILITY, SPECIALTIES, mockBooking, weekStartShown } from "./booking-fixtures";
import { renderPage } from "./utils";

afterEach(() => vi.unstubAllGlobals());

describe("consulta de horarios (CU-04)", () => {
	it("muestra tarjetas del mes, médico, calendario con 'Agotado' y la leyenda", async () => {
		mockBooking();
		renderPage(<BookingPage />);
		expect(await screen.findByText("Dr(a). Carlos Mendoza Prueba", { selector: "p" })).toBeInTheDocument();
		const month = await screen.findByRole("group", { name: "Cupos del mes" });
		expect(month).toHaveTextContent(/Disponibles.*12/);
		expect(month).toHaveTextContent(/Ocupados.*3/);
		expect(screen.getByText("Agotado")).toBeInTheDocument();
		const legend = screen.getByRole("list", { name: "Leyenda" });
		for (const label of ["Disponible", "Seleccionado", "Ocupado", "No disponible"]) {
			expect(within(legend).getByText(label)).toBeInTheDocument();
		}
		expect(screen.getByText(/Tópico de Urgencias/)).toBeInTheDocument();
		expect(SPECIALTIES.items).toHaveLength(2);
	});

	it("los bloques llevan su estado en texto; solo los disponibles se seleccionan", async () => {
		mockBooking();
		renderPage(<BookingPage />);
		const free = await screen.findByRole("button", { name: /08:00 - 08:30.*Disponible/ });
		expect(screen.getByRole("button", { name: /08:30 - 09:00.*Ocupado/ })).toBeDisabled();
		expect(screen.getByRole("button", { name: /09:00 - 09:30.*No disponible/ })).toBeDisabled();
		await userEvent.click(free);
		expect(screen.getByRole("button", { name: /08:00 - 08:30.*Seleccionado/ })).toHaveAttribute("aria-pressed", "true");
	});

	it("navega de semana con el teclado y avisa cuando no hay horarios", async () => {
		const fetchMock = mockBooking();
		renderPage(<BookingPage />);
		await screen.findByRole("button", { name: /08:00 - 08:30/ });
		screen.getByRole("button", { name: "Semana siguiente" }).focus();
		await userEvent.keyboard("{Enter}");
		const next = addLimaDays(weekStartShown(), 7);
		expect(await screen.findByText("No hay horarios disponibles")).toBeInTheDocument();
		expect(fetchMock.mock.calls.some(([url]) => String(url).includes(`weekStart=${next}`))).toBe(true);
		expect(utcToLimaParts(limaToUtc(next)).weekday).toBe(1);
		expect(limaWeekStart(limaToUtc(next))).toBe(next);
		expect(AVAILABILITY(weekStartShown()).days).toHaveLength(6);
	});
});
