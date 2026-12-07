import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProfilePage } from "../../src/react-app/pages/ProfilePage";
import { mockFetch, renderPage } from "./utils";

// 14/03/2026 19:00 en Lima = 15/03/2026 00:00 UTC.
const CHANGED_AT = Date.UTC(2026, 2, 15, 0, 0, 0);

const PROFILE = {
	id: "u1",
	email: "estudiante1.demo@unsch.edu.pe",
	role: "student",
	firstNames: "Diego Ángel",
	lastNames: "Prueba Ejemplo",
	dni: "72000001",
	phone: "920000001",
	studentCode: "20260001",
	school: "Ingeniería de Sistemas",
	passwordChangedAt: CHANGED_AT,
};

const PREFS = {
	preferences: ["appointment_booked", "appointment_cancelled", "appointment_rescheduled", "appointment_reminder", "penalty"].map(
		(type) => ({ type, emailEnabled: true }),
	),
};

afterEach(() => {
	vi.unstubAllGlobals();
});

function setup(patchStatus = 200) {
	const fetchMock = mockFetch((url, init) => {
		if (url.endsWith("/me/profile") && init.method === "PATCH") {
			return patchStatus === 200
				? { status: 200, body: { ...PROFILE, phone: JSON.parse(String(init.body)).phone } }
				: { status: 500, body: { error: { code: "INTERNAL_ERROR", message: "Ocurrió un error inesperado. Intenta nuevamente." } } };
		}
		if (url.endsWith("/me/profile")) return { status: 200, body: PROFILE };
		if (url.endsWith("/me/notification-preferences")) return { status: 200, body: PREFS };
		return undefined;
	});
	renderPage(<ProfilePage />, "/perfil");
	return fetchMock;
}

describe("ProfilePage (FR-016 a FR-019)", () => {
	it("tiene tres pestañas con el patrón ARIA", async () => {
		setup();
		const tabs = await screen.findAllByRole("tab");
		expect(tabs.map((tab) => tab.textContent)).toEqual(["Información Personal", "Seguridad", "Notificaciones"]);
		expect(tabs[0]).toHaveAttribute("aria-selected", "true");
		tabs[0]!.focus();
		await userEvent.keyboard("{ArrowRight}");
		expect(screen.getByRole("tab", { name: "Seguridad" })).toHaveAttribute("aria-selected", "true");
		expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", screen.getByRole("tab", { name: "Seguridad" }).id);
	});

	it("los datos institucionales son de solo lectura y el teléfono es editable", async () => {
		setup();
		expect(await screen.findByLabelText("DNI")).toHaveAttribute("readonly");
		expect(screen.getByLabelText("Correo institucional")).toHaveAttribute("readonly");
		expect(screen.getByLabelText("Código de estudiante")).toHaveValue("20260001");
		expect(screen.getByLabelText("Celular")).not.toHaveAttribute("readonly");
	});

	it("un teléfono inválido muestra el error al salir del campo", async () => {
		setup();
		const phone = await screen.findByLabelText("Celular");
		await userEvent.clear(phone);
		await userEvent.type(phone, "12345");
		await userEvent.tab();
		expect(await screen.findByText("Ingresa un celular de 9 dígitos que empiece por 9.")).toBeInTheDocument();
	});

	it("si falla el guardado aparece 'Reintentar' y se conserva lo ingresado", async () => {
		setup(500);
		const phone = await screen.findByLabelText("Celular");
		await userEvent.clear(phone);
		await userEvent.type(phone, "987654321");
		await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
		expect(await screen.findByRole("button", { name: "Reintentar" })).toBeInTheDocument();
		expect(screen.getByLabelText("Celular")).toHaveValue("987654321");
	});

	it("la pestaña Seguridad muestra el último cambio de contraseña en hora de Lima", async () => {
		setup();
		await userEvent.click(await screen.findByRole("tab", { name: "Seguridad" }));
		expect(screen.getByText(/14\/03\/2026 19:00/)).toBeInTheDocument();
		expect(screen.getByLabelText("Contraseña actual")).toBeInTheDocument();
		expect(screen.getByLabelText("Nueva contraseña")).toBeInTheDocument();
		expect(screen.getByLabelText("Confirmar nueva contraseña")).toBeInTheDocument();
	});
});
