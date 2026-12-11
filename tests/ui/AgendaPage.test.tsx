/** Agenda del médico como calendario (CU-09; FR-001 a FR-006; feature 005: FR-012 a FR-015). */
import type { AgendaSlot, AgendaWeek, DoctorAppointment } from "@shared/clinical";
import { addLimaDays, limaToUtc } from "@shared/datetime";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgendaPage } from "../../src/react-app/pages/AgendaPage";
import { mockFetch, renderPage } from "./utils";

// Martes 8 de diciembre de 2026, 08:00 en Lima.
const NOW = limaToUtc("2026-12-08", 480);
const at = (day: string, minute: number) => limaToUtc(`2026-12-${day}`, minute);

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(NOW);
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

function appointment(id: string, name: string, extra: Partial<DoctorAppointment> = {}, actions: Partial<DoctorAppointment["actions"]> = {}): DoctorAppointment {
	return {
		id,
		code: `C-2026-${id}`,
		status: "scheduled",
		startsAt: at("08", 540),
		student: { id: `s-${id}`, fullName: name, initials: "XX", studentCode: "20260001" },
		reason: "Control ficticio",
		arrivedAt: null,
		lateRecord: false,
		overdue: false,
		hasConsultation: false,
		...extra,
		actions: {
			canMarkArrival: false,
			canUndoArrival: false,
			canMarkNoShow: false,
			noShowAllowedAt: null,
			canUndoNoShow: false,
			canAttend: false,
			...actions,
		},
	};
}

const early = appointment("1", "Ana Ficticia", {}, { canMarkArrival: true, noShowAllowedAt: at("08", 550) });
const due = appointment("2", "Beto Ficticio", { startsAt: at("08", 570) }, { canMarkArrival: true, canMarkNoShow: true });
const waiting = appointment(
	"3",
	"Carla Ficticia",
	{ arrivedAt: NOW - 25 * 60_000, overdue: true, lateRecord: true },
	{ canAttend: true, canUndoArrival: true },
);
const late = appointment("4", "Dora Ficticia", { startsAt: at("10", 660), overdue: true, lateRecord: true });
const cancelled = appointment("5", "Eva Ficticia", { startsAt: at("10", 660), status: "cancelled", reason: null });

function slot(startsAt: number, state: AgendaSlot["state"], appointments: DoctorAppointment[] = [], closureReason: string | null = null): AgendaSlot {
	return { startsAt, endsAt: startsAt + 1_800_000, state, closureReason, appointments };
}

const SLOTS: Record<string, AgendaSlot[]> = {
	"2026-12-08": [
		slot(at("08", 540), "booked", [early]),
		slot(at("08", 570), "booked", [due]),
		slot(at("08", 600), "closed", [], "Feriado ficticio"),
		slot(at("08", 630), "free"),
	],
	"2026-12-09": [slot(at("09", 480), "free")],
	"2026-12-10": [slot(at("10", 660), "booked", [late, cancelled])],
};

const weekOf = (weekStart: string): AgendaWeek => ({
	weekStart,
	days: [0, 1, 2, 3, 4, 5].map((offset) => {
		const date = addLimaDays(weekStart, offset);
		return { date, slots: SLOTS[date] ?? [] };
	}),
});

function mockAgenda() {
	return mockFetch((url, init) => {
		if (init.method === "POST") return { status: 200, body: due };
		if (url.includes("/doctor/agenda/week")) {
			return { status: 200, body: weekOf(new URL(url, "http://localhost").searchParams.get("date")!) };
		}
		if (url.includes("/doctor/waiting")) return { status: 200, body: { items: [waiting] } };
		return undefined;
	});
}

type FetchMock = ReturnType<typeof mockAgenda>;
const posts = (fetchMock: FetchMock) =>
	fetchMock.mock.calls.filter(([, init]) => init?.method === "POST").map(([url]) => String(url));
const asked = (fetchMock: FetchMock, weekStart: string) =>
	fetchMock.mock.calls.some(([url]) => String(url).endsWith(`/doctor/agenda/week?date=${weekStart}`));

function cell(time: string, dayIndex: number) {
	const row = screen.getByRole("rowheader", { name: time }).closest("tr")!;
	return within(within(row).getAllByRole("cell")[dayIndex]!);
}
const appointmentButton = (name: string) => screen.findByRole("button", { name: new RegExp(name) });
const dateField = () => screen.getByLabelText("Fecha");
const pickDate = (value: string) => fireEvent.change(dateField(), { target: { value } });
const click = (name: string) => userEvent.click(screen.getByRole("button", { name }));

describe("Agenda de Citas como calendario (CU-09)", () => {
	it("muestra de lunes a sábado en columnas y las horas en filas, de la primera a la última", async () => {
		const fetchMock = mockAgenda();
		renderPage(<AgendaPage />);
		const table = within(await screen.findByRole("table"));
		expect(table.getAllByRole("columnheader").map((item) => item.textContent)).toEqual([
			"Hora",
			"Lun 07/12",
			"Mar 08/12",
			"Mié 09/12",
			"Jue 10/12",
			"Vie 11/12",
			"Sáb 12/12",
		]);
		expect(table.getAllByRole("rowheader").map((item) => item.textContent)).toEqual([
			"08:00",
			"08:30",
			"09:00",
			"09:30",
			"10:00",
			"10:30",
			"11:00",
		]);
		expect(asked(fetchMock, "2026-12-07")).toBe(true);
		expect(screen.queryByRole("tab")).not.toBeInTheDocument();
	});

	it("pone cada cita en su día y hora, y dice en texto libre, cerrado y sin atención", async () => {
		mockAgenda();
		renderPage(<AgendaPage />);
		await screen.findByRole("table");
		expect(cell("09:00", 1).getByRole("button", { name: /09:00.*Ana Ficticia.*Programada/ })).toBeInTheDocument();
		expect(cell("10:00", 1).getByText(/Cerrado: Feriado ficticio/)).toBeInTheDocument();
		expect(cell("10:30", 1).getByText("Libre")).toBeInTheDocument();
		expect(cell("08:00", 0).getByText("Sin atención")).toBeInTheDocument();
		const stacked = cell("11:00", 3).getAllByRole("button");
		expect(stacked.map((item) => item.textContent)).toEqual([
			expect.stringContaining("Dora Ficticia"),
			expect.stringContaining("Eva Ficticia"),
		]);
		expect(stacked[1]).toHaveTextContent("Cancelada");
	});

	it("con el teclado abre el detalle de una cita con sus acciones y Escape lo cierra", async () => {
		mockAgenda();
		renderPage(<AgendaPage />);
		const button = await appointmentButton("Ana Ficticia");
		button.focus();
		await userEvent.keyboard("{Enter}");
		const dialog = within(screen.getByRole("dialog", { name: "Ana Ficticia" }));
		expect(dialog.getByText(/C-2026-1 · Código 20260001 · Control ficticio/)).toBeInTheDocument();
		expect(dialog.getByRole("button", { name: "Marcar llegada" })).toBeInTheDocument();
		expect(dialog.queryByRole("button", { name: "Marcar inasistencia" })).not.toBeInTheDocument();
		expect(dialog.getByText(/Inasistencia disponible desde las 09:10/)).toBeInTheDocument();
		await userEvent.keyboard("{Escape}");
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		expect(button).toHaveFocus();
	});

	it("el detalle avisa si la cita está atrasada o con registro tardío", async () => {
		mockAgenda();
		renderPage(<AgendaPage />);
		await userEvent.click(await appointmentButton("Dora Ficticia"));
		const dialog = within(screen.getByRole("dialog", { name: "Dora Ficticia" }));
		expect(dialog.getByText("Atrasada")).toBeInTheDocument();
		expect(dialog.getByText("Registro tardío")).toBeInTheDocument();
	});

	it("marca la llegada desde el detalle", async () => {
		const fetchMock = mockAgenda();
		renderPage(<AgendaPage />);
		await userEvent.click(await appointmentButton("Ana Ficticia"));
		await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Marcar llegada" }));
		expect(await screen.findByText("Llegada registrada.")).toBeInTheDocument();
		expect(posts(fetchMock)).toEqual(["/api/v1/doctor/appointments/1/arrival"]);
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
	});

	it("la inasistencia pide confirmación antes de enviarse", async () => {
		const fetchMock = mockAgenda();
		renderPage(<AgendaPage />);
		await userEvent.click(await appointmentButton("Beto Ficticio"));
		await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Marcar inasistencia" }));
		const dialog = within(screen.getByRole("dialog", { name: "Marcar inasistencia" }));
		expect(posts(fetchMock)).toEqual([]);
		await userEvent.click(dialog.getByRole("button", { name: "Confirmar inasistencia" }));
		expect(await screen.findByText("Inasistencia registrada.")).toBeInTheDocument();
		expect(posts(fetchMock)).toEqual(["/api/v1/doctor/appointments/2/no-show"]);
	});

	it("lista la espera con el tiempo transcurrido, 'Atrasada' y el enlace para atender", async () => {
		mockAgenda();
		renderPage(<AgendaPage />);
		const list = within(await screen.findByRole("region", { name: "Pacientes en espera" }));
		expect(await list.findByText(/hace 25 min/)).toBeInTheDocument();
		expect(list.getByText("Atrasada")).toBeInTheDocument();
		expect(list.getByText("Registro tardío")).toBeInTheDocument();
		expect(list.getByRole("link", { name: /Atender/ })).toHaveAttribute("href", "/agenda/atencion/3");
		await userEvent.click(list.getByRole("button", { name: "Deshacer llegada" }));
		expect(await screen.findByText("Llegada deshecha.")).toBeInTheDocument();
	});

	it("las flechas de semana, el selector y «Hoy» piden la semana que toca", async () => {
		const fetchMock = mockAgenda();
		renderPage(<AgendaPage />);
		await screen.findByRole("table");
		await click("Semana siguiente");
		expect(await screen.findByText("Sin horarios esta semana")).toBeInTheDocument();
		expect(dateField()).toHaveValue("2026-12-15");
		expect(asked(fetchMock, "2026-12-14")).toBe(true);
		await click("Hoy");
		expect(dateField()).toHaveValue("2026-12-08");
		pickDate("2026-12-23");
		await vi.waitFor(() => expect(asked(fetchMock, "2026-12-21")).toBe(true));
	});

	it("un domingo muestra la semana que empieza el lunes siguiente", async () => {
		vi.setSystemTime(limaToUtc("2026-12-13", 600));
		const fetchMock = mockAgenda();
		renderPage(<AgendaPage />);
		expect(dateField()).toHaveValue("2026-12-14");
		await vi.waitFor(() => expect(asked(fetchMock, "2026-12-14")).toBe(true));
		pickDate("2026-12-20");
		expect(dateField()).toHaveValue("2026-12-21");
	});

	it("las flechas de día saltan el domingo", async () => {
		mockAgenda();
		renderPage(<AgendaPage />);
		pickDate("2026-12-12");
		await click("Día siguiente");
		expect(dateField()).toHaveValue("2026-12-14");
		await click("Día anterior");
		expect(dateField()).toHaveValue("2026-12-12");
	});

	it("un día sin horarios lo dice", async () => {
		mockAgenda();
		renderPage(<AgendaPage />);
		await screen.findByRole("table");
		expect(screen.queryByText("Sin horarios este día")).not.toBeInTheDocument();
		pickDate("2026-12-07");
		expect(screen.getByText("Sin horarios este día")).toBeInTheDocument();
	});
});
