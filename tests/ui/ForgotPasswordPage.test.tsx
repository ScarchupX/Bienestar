import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ForgotPasswordPage } from "../../src/react-app/pages/ForgotPasswordPage";
import { mockFetch, renderPage } from "./utils";

const NEUTRAL = "Si el correo está registrado, recibirá un enlace para restablecer su contraseña.";

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("ForgotPasswordPage (FR-021)", () => {
	it("tiene un campo de correo con label y el enlace para volver al login", () => {
		mockFetch(() => undefined);
		renderPage(<ForgotPasswordPage />, "/recuperar");
		expect(screen.getByLabelText("Correo Institucional UNSCH")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Volver a iniciar sesión" })).toHaveAttribute("href", "/login");
	});

	it("tras enviar muestra siempre el mensaje neutro", async () => {
		const fetchMock = mockFetch((url) => (url.endsWith("/auth/password-reset") ? { status: 202, body: { message: NEUTRAL } } : undefined));
		renderPage(<ForgotPasswordPage />, "/recuperar");
		await userEvent.type(screen.getByLabelText("Correo Institucional UNSCH"), "alguien@unsch.edu.pe");
		await userEvent.click(screen.getByRole("button", { name: "Enviar enlace" }));
		expect(await screen.findByText(NEUTRAL)).toHaveAttribute("role", "status");
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("un correo con formato inválido muestra el error al salir del campo", async () => {
		mockFetch(() => undefined);
		renderPage(<ForgotPasswordPage />, "/recuperar");
		await userEvent.type(screen.getByLabelText("Correo Institucional UNSCH"), "no-es-correo");
		await userEvent.tab();
		expect(await screen.findByText("Ingresa un correo electrónico válido.")).toBeInTheDocument();
		expect(screen.getByLabelText("Correo Institucional UNSCH")).toHaveAttribute("aria-invalid", "true");
	});
});
