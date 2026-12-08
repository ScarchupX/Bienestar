/** Agenda del médico (CU-09; FR-001 a FR-006). */
import type { AgendaDay, AgendaWeek, DoctorAppointment } from "@shared/clinical";
import { formatTime } from "@shared/datetime";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AgendaPage } from "../../src/react-app/pages/AgendaPage";
import { mockFetch, renderPage } from "./utils";

afterEach(() => vi.unstubAllGlobals());

const START = Date.now();

function appointment(id: string, name: string, extra: Partial<DoctorAppointment> = {}, actions: Partial<DoctorAppointment["actions"]> = {}): DoctorAppointment {
	return {
		id,
		code: `C-2026-${id}`,
		status: "scheduled",
		startsAt: START,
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

const early = appointment("1", "Ana Ficticia", {}, { canMarkArrival: true, noShowAllowedAt: START + 600_000 });
const due = appointment("2", "Beto Ficticio", {}, { canMarkArrival: true, canMarkNoShow: true });
const waiting = appointment(
	"3",
	"Carla Ficticia",
	{ arrivedAt: START - 25 * 60_000, overdue: true, lateRecord: true },
	{ canAttend: true, canUndoArrival: true },
);

const day: AgendaDay = {
	date: "2026-12-08",
	slots: [
		{ startsAt: START, endsAt: START + 1_800_000, state: "booked", closureReason: null, appointments: [early] },
		{ startsAt: START + 1_800_000, endsAt: START + 3_600_000, state: "booked", closureReason: null, appointments: [due] },
		{ startsAt: START + 3_600_000, endsAt: START + 5_400_000, state: "closed", closureReason: "Feriado ficticio", appointments: [] },
		{ startsAt: START + 5_400_000, endsAt: START + 7_200_000, state: "free", closureReason: null, appointments: [] },
	],
};

const week: AgendaWeek = {
	weekStart: "2026-12-07",
	days: ["07", "08", "09", "10", "11", "12"].map((d, index) => ({ date: `2026-12-${d}`, appointments: index })),
};

function mockAgenda() {
	return mockFetch((url, init) => {
		if (init.method === "POST") return { status: 200, body: due };
		if (url.includes("/doctor/agenda/week")) return { status: 200, body: week };
		if (url.includes("/doctor/agenda")) return { status: 200, body: day };
		if (url.includes("/doctor/waiting")) return { status: 200, body: { items: [waiting] } };
		return undefined;
	});
}

const posts = (fetchMock: ReturnType<typeof mockAgenda>) =>
	fetchMock.mock.calls.filter(([, init]) => init?.method === "POST").map(([url]) => String(url));

const card = (name: string) => screen.findByRole("article", { name: new RegExp(name) });

describe("Agenda de Citas (CU-09)", () => {
	it("muestra los bloques del día y solo los botones que permite cada cita", async () => {
		mockAgenda();
		renderPage(<AgendaPage />);
		const first = within(await card("Ana Ficticia"));
		expect(first.getByRole("button", { name: "Marcar llegada" })).toBeInTheDocument();
		expect(first.queryByRole("button", { name: "Marcar inasistencia" })).not.toBeInTheDocument();
		expect(first.getByText(new RegExp(`Inasistencia disponible desde las ${formatTime(START + 600_000)}`))).toBeInTheDocument();
		expect(screen.getByText(/Feriado ficticio/)).toBeInTheDocument();
		expect(screen.getByText("Libre")).toBeInTheDocument();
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

	it("marca la llegada con el teclado", async () => {
		const fetchMock = mockAgenda();
		renderPage(<AgendaPage />);
		within(await card("Ana Ficticia"))
			.getByRole("button", { name: "Marcar llegada" })
			.focus();
		await userEvent.keyboard("{Enter}");
		expect(await screen.findByText("Llegada registrada.")).toBeInTheDocument();
		expect(posts(fetchMock)).toEqual(["/api/v1/doctor/appointments/1/arrival"]);
	});

	it("la inasistencia pide confirmación antes de enviarse", async () => {
		const fetchMock = mockAgenda();
		renderPage(<AgendaPage />);
		await userEvent.click(within(await card("Beto Ficticio")).getByRole("button", { name: "Marcar inasistencia" }));
		const dialog = within(screen.getByRole("dialog", { name: "Marcar inasistencia" }));
		expect(posts(fetchMock)).toEqual([]);
		await userEvent.click(dialog.getByRole("button", { name: "Confirmar inasistencia" }));
		expect(await screen.findByText("Inasistencia registrada.")).toBeInTheDocument();
		expect(posts(fetchMock)).toEqual(["/api/v1/doctor/appointments/2/no-show"]);
	});

	it("cambia a la vista semanal y al elegir un día vuelve a la diaria", async () => {
		const fetchMock = mockAgenda();
		renderPage(<AgendaPage />);
		await userEvent.click(screen.getByRole("tab", { name: "Semana" }));
		await userEvent.click(await screen.findByRole("button", { name: /11\/12\/2026.*4 citas/ }));
		expect(screen.getByRole("tab", { name: "Día" })).toHaveAttribute("aria-selected", "true");
		expect(screen.getByLabelText("Fecha")).toHaveValue("2026-12-11");
		expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/doctor/agenda?date=2026-12-11"))).toBe(true);
	});
});
