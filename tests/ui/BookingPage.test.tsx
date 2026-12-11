import type { Appointment } from "@shared/appointments";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BookingPage } from "../../src/react-app/pages/BookingPage";
import { back, blockStart, chooseDoctor, mockBooking, next, pickSlot, SPECIALTIES, toSchedule, toSummary } from "./booking-fixtures";
import { renderPage, type FetchHandler } from "./utils";

afterEach(() => vi.unstubAllGlobals());

const created = { id: "cit-1", code: "C-2026-00123", status: "scheduled", startsAt: blockStart(480) } as Appointment;

/** Dos especialidades con médico para probar el cambio de especialidad, y una sin médicos. */
const moreSpecialties = {
	items: [
		SPECIALTIES.items[0]!,
		{
			...SPECIALTIES.items[0]!,
			id: "esp-odontologia",
			name: "Odontología",
			doctors: [{ ...SPECIALTIES.items[0]!.doctors[0]!, id: "m2", fullName: "Rosa Quispe Prueba" }],
		},
		{ ...SPECIALTIES.items[0]!, id: "esp-nutricion", name: "Nutrición", doctors: [] },
	],
};
const withMoreSpecialties: FetchHandler = (url) =>
	url.endsWith("/specialties") ? { status: 200, body: moreSpecialties } : undefined;

const post: (status: number, body: unknown) => FetchHandler = (status, body) => (url, init) =>
	url.endsWith("/me/appointments") && init.method === "POST" ? { status, body } : undefined;

const steps = () =>
	within(screen.getByRole("list", { name: "Pasos de la reserva" }))
		.getAllByRole("listitem")
		.map((step) => step.textContent ?? "");
const currentStep = () => steps().findIndex((step) => step.includes("En curso")) + 1;

const specialtySelect = () => screen.getByLabelText("Especialidad Médica");
const doctorSelect = () => screen.getByLabelText("Médico Responsable");
const summaryRegion = () => screen.queryByRole("region", { name: "Resumen de Cita Médica" });
const summary = () => within(screen.getByRole("region", { name: "Resumen de Cita Médica" }));
const confirm = () => userEvent.click(summary().getByRole("button", { name: "Confirmar Cita Médica" }));
const reason = () => summary().getByLabelText(/Motivo de consulta/);
const accept = () => summary().getByRole("checkbox", { name: /Acepto el reglamento/ });
const stepHeading = (name: string) => screen.getByRole("heading", { name });

describe("reserva paso a paso (CU-05)", () => {
	it("abre solo el paso 1, con especialidad y médico sin elegir", async () => {
		mockBooking();
		renderPage(<BookingPage />);
		await screen.findByRole("option", { name: "Medicina General" });
		expect(currentStep()).toBe(1);
		expect(specialtySelect()).toHaveValue("");
		expect(doctorSelect()).toHaveValue("");
		expect(screen.queryByRole("button", { name: "Semana siguiente" })).not.toBeInTheDocument();
		expect(summaryRegion()).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Atrás" })).not.toBeInTheDocument();
	});

	it("«Continuar» no avanza si falta algo y dice qué", async () => {
		mockBooking();
		renderPage(<BookingPage />);
		await screen.findByRole("option", { name: "Medicina General" });
		await next();
		expect(screen.getByRole("alert")).toHaveTextContent("Elige una especialidad.");
		await userEvent.selectOptions(specialtySelect(), "esp-medicina");
		await next();
		expect(screen.getByRole("alert")).toHaveTextContent("Elige un médico.");
		expect(currentStep()).toBe(1);
	});

	it("cambiar de especialidad deja el médico sin elegir; sin médicos no deja continuar", async () => {
		mockBooking(withMoreSpecialties);
		renderPage(<BookingPage />);
		await chooseDoctor();
		await userEvent.selectOptions(specialtySelect(), "esp-odontologia");
		expect(doctorSelect()).toHaveValue("");
		await userEvent.selectOptions(specialtySelect(), "esp-nutricion");
		expect(screen.getByText("Esta especialidad todavía no tiene médicos programados.")).toBeInTheDocument();
		await next();
		expect(currentStep()).toBe(1);
	});

	it("en el paso 2 marca el 1 como listo y exige un horario", async () => {
		mockBooking();
		renderPage(<BookingPage />);
		await toSchedule();
		expect(steps()[0]).toContain("Listo");
		expect(steps()[0]).toContain("Medicina General");
		expect(screen.queryByLabelText("Especialidad Médica")).not.toBeInTheDocument();
		await screen.findByRole("button", { name: "Semana siguiente" });
		await next();
		expect(screen.getByRole("alert")).toHaveTextContent("Elige un horario para continuar.");
		expect(currentStep()).toBe(2);
		expect(summaryRegion()).not.toBeInTheDocument();
	});

	it("«Atrás» conserva todo y termina con el código de la cita", async () => {
		const fetchMock = mockBooking(post(201, created));
		renderPage(<BookingPage />);
		await toSummary();
		expect(screen.getByText(/menos de 24 horas/)).toBeInTheDocument();
		expect(await summary().findByText("20260001", { exact: false })).toBeInTheDocument();
		expect(summary().getByRole("button", { name: "Confirmar Cita Médica" })).toBeDisabled();
		await userEvent.type(reason(), "Control general");
		await userEvent.click(accept());

		await back();
		expect(screen.getByRole("button", { name: /08:00 - 08:30.*Seleccionado/ })).toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: "Semana siguiente" }));
		await screen.findByText("No hay horarios disponibles");
		await userEvent.click(screen.getByRole("button", { name: "Semana anterior" }));
		expect(await screen.findByRole("button", { name: /08:00 - 08:30.*Seleccionado/ })).toBeInTheDocument();
		await back();
		expect(specialtySelect()).toHaveValue("esp-medicina");
		expect(doctorSelect()).toHaveValue("m1");
		await next();
		await next();
		expect(reason()).toHaveValue("Control general");
		expect(accept()).toBeChecked();

		await confirm();
		expect(await screen.findByText("C-2026-00123")).toBeInTheDocument();
		expect(screen.queryByText(/correo/i)).not.toBeInTheDocument();
		expect(screen.getByRole("link", { name: /Ver ticket/ })).toHaveAttribute("href", "/horarios/ticket/cit-1");
		const call = fetchMock.mock.calls.find(([, init]) => init?.method === "POST")!;
		expect(JSON.parse(String(call[1]!.body))).toEqual({ blockId: "b-480", reason: "Control general", acceptRules: true });
	});

	it("cambiar de médico descarta el horario y conserva el motivo", async () => {
		mockBooking(withMoreSpecialties);
		renderPage(<BookingPage />);
		await toSummary();
		await userEvent.type(reason(), "Control");
		await back();
		await back();
		await chooseDoctor("esp-odontologia", "m2");
		await next();
		await screen.findByRole("button", { name: /08:00 - 08:30.*Disponible/ });
		await next();
		expect(screen.getByRole("alert")).toHaveTextContent("Elige un horario para continuar.");
		await pickSlot();
		await next();
		expect(reason()).toHaveValue("Control");
	});

	it("tras SLOT_TAKEN vuelve al paso 2 con aviso, refresca los horarios y conserva el motivo", async () => {
		const message = "El horario seleccionado acaba de ser reservado. Elige otro.";
		const fetchMock = mockBooking(post(409, { error: { code: "SLOT_TAKEN", message } }));
		renderPage(<BookingPage />);
		await toSummary();
		await userEvent.type(reason(), "Control");
		await userEvent.click(accept());
		const requests = () => fetchMock.mock.calls.filter(([url]) => String(url).includes("/availability")).length;
		const before = requests();
		await confirm();
		expect(await screen.findByRole("alert")).toHaveTextContent(message);
		expect(currentStep()).toBe(2);
		expect(screen.getByRole("heading", { name: /Horarios para sábado/ })).toBeInTheDocument();
		await vi.waitFor(() => expect(requests()).toBeGreaterThan(before));
		await pickSlot();
		await next();
		expect(reason()).toHaveValue("Control");
	});

	it("«Limpiar Selección» borra horario, motivo y aceptación y vuelve al paso 2", async () => {
		mockBooking();
		renderPage(<BookingPage />);
		await toSummary();
		await userEvent.type(reason(), "Control");
		await userEvent.click(accept());
		await userEvent.click(summary().getByRole("button", { name: "Limpiar Selección" }));
		expect(currentStep()).toBe(2);
		await pickSlot();
		await next();
		expect(reason()).toHaveValue("");
		expect(accept()).not.toBeChecked();
	});

	it("«Hacer otra reserva» vuelve al paso 1 vacío", async () => {
		mockBooking(post(201, created));
		renderPage(<BookingPage />);
		await toSummary();
		await userEvent.click(accept());
		await confirm();
		await userEvent.click(await screen.findByRole("button", { name: "Hacer otra reserva" }));
		expect(currentStep()).toBe(1);
		expect(specialtySelect()).toHaveValue("");
		expect(doctorSelect()).toHaveValue("");
	});

	it("al cambiar de paso lleva el foco al título del paso", async () => {
		mockBooking();
		renderPage(<BookingPage />);
		await toSchedule();
		expect(stepHeading("Paso 2 de 3: Fecha & Horario")).toHaveFocus();
		await back();
		expect(stepHeading("Paso 1 de 3: Especialidad & Médico")).toHaveFocus();
	});

	it("un error de red permite reintentar", async () => {
		let attempts = 0;
		mockBooking((url, init) => {
			if (!url.endsWith("/me/appointments") || init.method !== "POST") return undefined;
			attempts += 1;
			return attempts === 1 ? { status: 500, body: { error: { code: "INTERNAL_ERROR", message: "Ocurrió un error inesperado." } } } : { status: 201, body: created };
		});
		renderPage(<BookingPage />);
		await toSummary();
		await userEvent.click(accept());
		await confirm();
		expect(await screen.findByRole("alert")).toHaveTextContent("Ocurrió un error inesperado.");
		await confirm();
		expect(await screen.findByText("C-2026-00123")).toBeInTheDocument();
	});
});
