import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SchedulesSection } from "../../src/react-app/pages/admin/SchedulesSection";
import { mockFetch, renderPage } from "./utils";

const specialty = {
	id: "esp-medicina",
	name: "Medicina General",
	description: "",
	scheduleInfo: "Lun–Vie 08:00–18:00",
	bookable: true,
	weekdays: [1, 2, 3, 4, 5],
	opensAt: "08:00",
	closesAt: "18:00",
};
const CATALOGS = {
	doctors: [
		{ id: "m1", fullName: "Carlos Mendoza Prueba", active: true, specialty },
		{ id: "m2", fullName: "Lucía Quispe Ejemplo", active: false, specialty },
	],
	rooms: [{ id: "c1", name: "Consultorio 1", location: "Primer piso" }],
};
const SCHEDULE = {
	id: "h1",
	doctorId: "m2",
	roomId: "c1",
	weekdays: [1, 3],
	shift: "morning",
	startTime: "08:00",
	endTime: "12:00",
	validFrom: "2026-12-07",
	validTo: "2027-01-31",
	version: 1,
};

afterEach(() => vi.unstubAllGlobals());

function setup(post?: { status: number; body: unknown }) {
	const fetchMock = mockFetch((url, init) => {
		if (url.endsWith("/admin/schedule-catalogs")) return { status: 200, body: CATALOGS };
		if (url.includes("/admin/schedules?")) return { status: 200, body: { items: url.includes("m2") ? [SCHEDULE] : [] } };
		if (url.endsWith("/admin/schedules") && init.method === "POST") return post;
		if (url.includes("/admin/agenda")) return { status: 200, body: { blocks: [] } };
		if (url.includes("/admin/closures")) return { status: 200, body: { items: [] } };
		return undefined;
	});
	renderPage(<SchedulesSection />);
	return fetchMock;
}

async function doctorSelect() {
	await screen.findByRole("option", { name: /Carlos Mendoza Prueba/ });
	return screen.getByLabelText("Médico");
}

async function openForm() {
	await userEvent.selectOptions(await doctorSelect(), "m1");
	await userEvent.click(screen.getByRole("button", { name: "Nueva programación" }));
	return screen.getByRole("dialog", { name: "Nueva programación" });
}

describe("SchedulesSection (CU-15)", () => {
	it("el formulario tiene labels y muestra los errores en el campo sin enviar", async () => {
		const fetchMock = setup();
		const dialog = await openForm();
		for (const label of ["Turno", "Hora de inicio", "Hora de fin", "Consultorio", "Vigente desde", "Vigente hasta"]) {
			expect(within(dialog).getByLabelText(new RegExp(label))).toBeInTheDocument();
		}
		await userEvent.click(within(dialog).getByRole("button", { name: "Guardar programación" }));
		expect(await within(dialog).findByText("Selecciona al menos un día, de lunes a sábado, sin repetir.")).toBeInTheDocument();
		expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
	});

	it("avisa cuántos bloques creó", async () => {
		setup({ status: 201, body: { schedule: SCHEDULE, generatedBlocks: 64 } });
		const dialog = await openForm();
		await userEvent.click(within(dialog).getByRole("checkbox", { name: "Lunes" }));
		await userEvent.selectOptions(within(dialog).getByLabelText(/Consultorio/), "c1");
		await userEvent.click(within(dialog).getByRole("button", { name: "Guardar programación" }));
		expect(await screen.findByText("Programación guardada: 64 bloques creados.")).toBeInTheDocument();
	});

	it("muestra el mensaje de cruce", async () => {
		const message = "El horario se cruza con otra programación: lunes de 08:00 a 12:00.";
		setup({ status: 409, body: { error: { code: "SCHEDULE_OVERLAP", message } } });
		const dialog = await openForm();
		await userEvent.click(within(dialog).getByRole("checkbox", { name: "Lunes" }));
		await userEvent.selectOptions(within(dialog).getByLabelText(/Consultorio/), "c1");
		await userEvent.click(within(dialog).getByRole("button", { name: "Guardar programación" }));
		expect(await within(dialog).findByRole("alert")).toHaveTextContent(message);
	});

	it("un médico no activo se marca y solo permite dar de baja", async () => {
		setup();
		const select = await doctorSelect();
		expect(within(select).getByRole("option", { name: /Lucía Quispe Ejemplo.*No activo/ })).toBeInTheDocument();
		await userEvent.selectOptions(select, "m2");
		expect(await screen.findByRole("button", { name: /Dar de baja/ })).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /Modificar/ })).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Nueva programación" })).not.toBeInTheDocument();
	});
});
