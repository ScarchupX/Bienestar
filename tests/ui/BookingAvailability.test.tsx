import { addLimaDays, limaToUtc, limaWeekStart, utcToLimaParts } from "@shared/datetime";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BookingPage } from "../../src/react-app/pages/BookingPage";
import { AVAILABILITY, chooseDoctor, mockBooking, next, pickSlot, SPECIALTIES, toSchedule, weekStartShown } from "./booking-fixtures";
import { renderPage } from "./utils";

afterEach(() => vi.unstubAllGlobals());

describe("consulta de horarios (CU-04)", () => {
	it("muestra el médico en el paso 1 y las tarjetas del mes, calendario y leyenda en el 2", async () => {
		mockBooking();
		renderPage(<BookingPage />);
		await chooseDoctor();
		expect(screen.getByText("Dr(a). Carlos Mendoza Prueba", { selector: "p" })).toBeInTheDocument();
		await next();
		const month = await screen.findByRole("group", { name: "Cupos del mes" });
		expect(month).toHaveTextContent(/Disponibles.*12/);
		expect(month).toHaveTextContent(/Ocupados.*3/);
		expect(screen.getByText("Agotado")).toBeInTheDocument();
		const legend = screen.getByRole("list", { name: "Leyenda" });
		for (const label of ["Disponible", "Seleccionado", "Ocupado", "No disponible"]) {
			expect(within(legend).getByText(label)).toBeInTheDocument();
		}
		expect(SPECIALTIES.items).toHaveLength(2);
	});

	it("los bloques llevan su estado en texto; solo los disponibles se seleccionan", async () => {
		mockBooking();
		renderPage(<BookingPage />);
		await toSchedule();
		const free = await screen.findByRole("button", { name: /08:00 - 08:30.*Disponible/ });
		expect(screen.getByRole("button", { name: /08:30 - 09:00.*Ocupado/ })).toBeDisabled();
		expect(screen.getByRole("button", { name: /09:00 - 09:30.*No disponible/ })).toBeDisabled();
		await userEvent.click(free);
		expect(screen.getByRole("button", { name: /08:00 - 08:30.*Seleccionado/ })).toHaveAttribute("aria-pressed", "true");
	});

	it("navega de semana con el teclado y avisa cuando no hay horarios", async () => {
		const fetchMock = mockBooking();
		renderPage(<BookingPage />);
		await toSchedule();
		await screen.findByRole("button", { name: /08:00 - 08:30/ });
		screen.getByRole("button", { name: "Semana siguiente" }).focus();
		await userEvent.keyboard("{Enter}");
		const following = addLimaDays(weekStartShown(), 7);
		expect(await screen.findByText("No hay horarios disponibles")).toBeInTheDocument();
		expect(fetchMock.mock.calls.some(([url]) => String(url).includes(`weekStart=${following}`))).toBe(true);
		expect(utcToLimaParts(limaToUtc(following)).weekday).toBe(1);
		expect(limaWeekStart(limaToUtc(following))).toBe(following);
		expect(AVAILABILITY(weekStartShown()).days).toHaveLength(6);
	});

	it("un estudiante suspendido recorre los pasos, ve el aviso desde que elige médico y no puede confirmar", async () => {
		const message = "No puedes reservar hasta el 05/01/2027: 2 inasistencias injustificadas.";
		mockBooking(undefined, { penalty: { reason: "2 inasistencias injustificadas", endsAt: Date.UTC(2027, 0, 5, 17) } });
		renderPage(<BookingPage />);
		expect(screen.getByText(/Tópico de Urgencias/)).toBeInTheDocument();
		await chooseDoctor();
		expect(await screen.findByRole("alert")).toHaveTextContent(message);
		await next();
		expect(screen.getByRole("alert")).toHaveTextContent(message);
		expect(screen.getByText(/Tópico de Urgencias/)).toBeInTheDocument();
		await pickSlot();
		await next();
		expect(screen.getByRole("alert")).toHaveTextContent(message);
		expect(screen.getByText(/Tópico de Urgencias/)).toBeInTheDocument();
		await userEvent.click(screen.getByRole("checkbox", { name: /Acepto el reglamento/ }));
		expect(screen.getByRole("button", { name: "Confirmar Cita Médica" })).toBeDisabled();
	});
});
