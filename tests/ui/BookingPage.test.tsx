import type { Appointment } from "@shared/appointments";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BookingPage } from "../../src/react-app/pages/BookingPage";
import { blockStart, mockBooking, SPECIALTIES } from "./booking-fixtures";
import { renderPage, type FetchHandler } from "./utils";

afterEach(() => vi.unstubAllGlobals());

const created = { id: "cit-1", code: "C-2026-00123", status: "scheduled", startsAt: blockStart(480) } as Appointment;

/** Dos especialidades con médico para probar el cambio de especialidad. */
const twoSpecialties = {
	items: [
		SPECIALTIES.items[0]!,
		{
			...SPECIALTIES.items[0]!,
			id: "esp-odontologia",
			name: "Odontología",
			doctors: [{ ...SPECIALTIES.items[0]!.doctors[0]!, id: "m2", fullName: "Rosa Quispe Prueba" }],
		},
		SPECIALTIES.items[1]!,
	],
};

const post: (status: number, body: unknown) => FetchHandler = (status, body) => (url, init) =>
	url.endsWith("/me/appointments") && init.method === "POST" ? { status, body } : undefined;

async function pickSlot() {
	await userEvent.click(await screen.findByRole("button", { name: /08:00 - 08:30.*Disponible/ }));
}

const summary = () => within(screen.getByRole("region", { name: "Resumen de Cita Médica" }));
const confirm = () => summary().getByRole("button", { name: "Confirmar Cita Médica" });
const reason = () => summary().getByLabelText(/Motivo de consulta/);
const accept = () => summary().getByRole("checkbox", { name: /Acepto el reglamento/ });

describe("asistente de reserva (CU-05)", () => {
	it("muestra los 3 pasos, exige la aceptación, avisa las 24 h y termina con el código", async () => {
		const fetchMock = mockBooking(post(201, created));
		renderPage(<BookingPage />);
		const steps = within(screen.getByRole("list", { name: "Pasos de la reserva" })).getAllByRole("listitem");
		expect(steps.map((step) => step.textContent)).toEqual([
			expect.stringContaining("Especialidad & Médico"),
			expect.stringContaining("Fecha & Horario"),
			expect.stringContaining("Confirmación & Ticket"),
		]);
		await pickSlot();
		expect(screen.getByText(/menos de 24 horas/)).toBeInTheDocument();
		expect(await summary().findByText("20260001", { exact: false })).toBeInTheDocument();
		expect(confirm()).toBeDisabled();
		await userEvent.type(reason(), "Control general");
		await userEvent.click(accept());
		await userEvent.click(confirm());
		expect(await screen.findByText("C-2026-00123")).toBeInTheDocument();
		expect(screen.queryByText(/correo/i)).not.toBeInTheDocument();
		expect(screen.getByRole("link", { name: /Ver ticket/ })).toHaveAttribute("href", "/horarios/ticket/cit-1");
		const call = fetchMock.mock.calls.find(([, init]) => init?.method === "POST")!;
		expect(JSON.parse(String(call[1]!.body))).toEqual({ blockId: "b-480", reason: "Control general", acceptRules: true });
	});

	it("retroceder de semana conserva todo; cambiar especialidad conserva solo el motivo; limpiar borra", async () => {
		mockBooking((url) => (url.endsWith("/specialties") ? { status: 200, body: twoSpecialties } : undefined));
		renderPage(<BookingPage />);
		await pickSlot();
		await userEvent.type(reason(), "Control");
		await userEvent.click(screen.getByRole("button", { name: "Semana siguiente" }));
		await screen.findByText("No hay horarios disponibles");
		await userEvent.click(screen.getByRole("button", { name: "Semana anterior" }));
		expect(await screen.findByRole("button", { name: /08:00 - 08:30.*Seleccionado/ })).toBeInTheDocument();
		expect(reason()).toHaveValue("Control");

		await userEvent.selectOptions(screen.getByLabelText("Especialidad Médica"), "esp-odontologia");
		expect(summary().getByText("Elige un horario")).toBeInTheDocument();
		expect(screen.getByLabelText("Médico Responsable")).toHaveValue("m2");
		expect(reason()).toHaveValue("Control");

		await pickSlot();
		await userEvent.click(summary().getByRole("button", { name: "Limpiar Selección" }));
		expect(summary().getByText("Elige un horario")).toBeInTheDocument();
		expect(reason()).toHaveValue("");
	});

	it("tras SLOT_TAKEN conserva especialidad, médico, fecha y motivo y refresca la cuadrícula", async () => {
		const message = "El horario seleccionado acaba de ser reservado. Elige otro.";
		const fetchMock = mockBooking(post(409, { error: { code: "SLOT_TAKEN", message } }));
		renderPage(<BookingPage />);
		await pickSlot();
		await userEvent.type(reason(), "Control");
		await userEvent.click(accept());
		const before = fetchMock.mock.calls.filter(([url]) => String(url).includes("/availability")).length;
		await userEvent.click(confirm());
		expect(await screen.findByRole("alert")).toHaveTextContent(message);
		expect(reason()).toHaveValue("Control");
		expect(screen.getByRole("heading", { name: /Horarios para sábado/ })).toBeInTheDocument();
		expect(summary().getByText("Elige un horario")).toBeInTheDocument();
		expect(fetchMock.mock.calls.filter(([url]) => String(url).includes("/availability")).length).toBeGreaterThan(before);
	});

	it("un estudiante suspendido ve motivo y fecha y no puede confirmar", async () => {
		mockBooking(undefined, { penalty: { reason: "2 inasistencias injustificadas", endsAt: Date.UTC(2027, 0, 5, 17) } });
		renderPage(<BookingPage />);
		await pickSlot();
		expect(screen.getByRole("alert")).toHaveTextContent("No puedes reservar hasta el 05/01/2027: 2 inasistencias injustificadas.");
		await userEvent.click(accept());
		expect(confirm()).toBeDisabled();
	});

	it("un error de red permite reintentar", async () => {
		let attempts = 0;
		mockBooking((url, init) => {
			if (!url.endsWith("/me/appointments") || init.method !== "POST") return undefined;
			attempts += 1;
			return attempts === 1 ? { status: 500, body: { error: { code: "INTERNAL_ERROR", message: "Ocurrió un error inesperado." } } } : { status: 201, body: created };
		});
		renderPage(<BookingPage />);
		await pickSlot();
		await userEvent.click(accept());
		await userEvent.click(confirm());
		expect(await screen.findByRole("alert")).toHaveTextContent("Ocurrió un error inesperado.");
		await userEvent.click(confirm());
		expect(await screen.findByText("C-2026-00123")).toBeInTheDocument();
	});
});
