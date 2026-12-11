import type { StudentDashboard } from "@shared/appointments";
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StudentHome } from "../../src/react-app/pages/StudentHome";
import { appointment } from "./appointment-fixtures";
import { mockBooking } from "./booking-fixtures";
import { renderPage } from "./utils";

afterEach(() => vi.unstubAllGlobals());

const dashboard = (over: Partial<StudentDashboard> = {}): StudentDashboard => ({
	cycle: "2026-II",
	kpis: { scheduled: 1, attended: 4, cancellations: 0, cancellationLimit: 2, activePenalties: 0 },
	nextAppointment: appointment(),
	needsReschedule: [],
	penalty: null,
	...over,
});

function setup(body: StudentDashboard) {
	mockBooking((url) => (url.endsWith("/me/dashboard") ? { status: 200, body } : undefined));
	renderPage(<StudentHome firstName="Diego" />);
}

describe("inicio del estudiante (FR-035)", () => {
	it("muestra bienvenida, indicadores, cita vigente, acciones, especialidades y normativa", async () => {
		setup(dashboard());
		expect(screen.getByRole("heading", { name: /Bienvenido\(a\), Diego/ })).toBeInTheDocument();
		expect(await screen.findByText(/20260001/)).toBeInTheDocument();
		expect(screen.getByText(/Ingeniería de Sistemas/)).toBeInTheDocument();
		const kpis = within(await screen.findByRole("group", { name: "Indicadores del ciclo 2026-II" }));
		for (const label of ["Citas programadas", "Citas atendidas", "Cancelaciones", "Penalidades"]) {
			expect(kpis.getByText(label)).toBeInTheDocument();
		}
		expect(kpis.getByText("Límite: 2 por ciclo")).toBeInTheDocument();

		const current = within(screen.getByRole("region", { name: "Cita programada vigente" }));
		for (const text of [/C-2026-00001/, /Medicina General/, /11 de enero/, /08:00/, /Carlos Mendoza Prueba/, /Consultorio 1/, /10 minutos/]) {
			expect(current.getByText(text)).toBeInTheDocument();
		}

		const actions = within(screen.getByRole("region", { name: "Acciones rápidas" }));
		expect(actions.getByRole("link", { name: /Agendar Nueva Cita/ })).toHaveAttribute("href", "/horarios");
		expect(actions.getByRole("link", { name: /Historial de Citas/ })).toHaveAttribute("href", "/citas");
		expect(actions.getByRole("link", { name: /Historial Clínico/ })).toHaveAttribute("href", "/historial");
		expect(actions.getByRole("link", { name: /Recetas Vigentes/ })).toHaveAttribute("href", "/recetas");
		expect(actions.queryByText("Próximamente")).not.toBeInTheDocument();

		const specialties = within(screen.getByRole("region", { name: "Especialidades disponibles" }));
		expect(await specialties.findByText("Lun–Vie 08:00–18:00")).toBeInTheDocument();
		expect(specialties.getByText(/24 horas, sin cita/)).toBeInTheDocument();
		expect(screen.getByRole("region", { name: "Normativa de cancelación" })).toHaveTextContent("24 horas");
		expect(screen.queryByRole("img", { name: /QR/ })).not.toBeInTheDocument();
	});

	it("sin cita vigente ofrece agendar", async () => {
		setup(dashboard({ nextAppointment: null }));
		expect(await screen.findByText("No tienes citas programadas")).toBeInTheDocument();
	});

	it("avisa la suspensión y las citas por reprogramar", async () => {
		setup(
			dashboard({
				penalty: { reason: "2 inasistencias injustificadas", endsAt: Date.UTC(2027, 0, 5, 17) },
				needsReschedule: [appointment({ id: "cit-9", code: "C-2026-00009", status: "reschedule_required" })],
			}),
		);
		expect(await screen.findByText("No puedes reservar hasta el 05/01/2027: 2 inasistencias injustificadas.")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: /C-2026-00009/ })).toHaveAttribute("href", "/citas/cit-9");
	});
});
