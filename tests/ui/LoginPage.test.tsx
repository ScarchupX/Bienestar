import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginPage } from "../../src/react-app/pages/LoginPage";
import { mockFetch, renderRoutes } from "./utils";

const DEMO = {
	accounts: [
		{ role: "student", displayName: "Diego Á. Prueba E.", email: "estudiante1.demo@unsch.edu.pe", password: "Demo2026estudiante", detail: "Cód. 20260001" },
		{ role: "doctor", displayName: "Carlos A. Mendoza P.", email: "medico.general.demo@unsch.edu.pe", password: "Demo2026medico", detail: "CMP 10001" },
		{ role: "admin", displayName: "Rosa E. Ficticia D.", email: "admin.demo@unsch.edu.pe", password: "Demo2026admin", detail: "Administradora del sistema" },
	],
};

const SESSION = {
	user: { id: "u1", email: "estudiante1.demo@unsch.edu.pe", role: "student", roleLabel: "Estudiante", firstNames: "Diego", lastNames: "Prueba", initials: "PD", subtitle: null },
	homePath: "/inicio",
};

function renderLogin(path = "/login") {
	return renderRoutes(
		[
			{ path: "/login", element: <LoginPage /> },
			{ path: "/inicio", element: <p>Página de inicio</p> },
			{ path: "/recuperar", element: <p>Recuperar</p> },
		],
		path,
	);
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("LoginPage (FR-001 a FR-004, FR-008, FR-020)", () => {
	it("cada campo tiene label visible y el botón mostrar u ocultar tiene nombre accesible", async () => {
		mockFetch(() => ({ status: 404 }));
		renderLogin();
		expect(screen.getByLabelText("Correo Institucional UNSCH")).toBeInTheDocument();
		expect(screen.getByLabelText("Contraseña")).toHaveAttribute("type", "password");
		const toggle = screen.getByRole("button", { name: "Mostrar contraseña" });
		await userEvent.click(toggle);
		expect(screen.getByLabelText("Contraseña")).toHaveAttribute("type", "text");
		expect(screen.getByRole("button", { name: "Ocultar contraseña" })).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "¿Olvidó su contraseña institucional?" })).toHaveAttribute("href", "/recuperar");
	});

	it("credenciales incorrectas → mensaje exacto, contraseña vacía y correo conservado", async () => {
		mockFetch((url) =>
			url.endsWith("/auth/login")
				? { status: 401, body: { error: { code: "INVALID_CREDENTIALS", message: "Correo electrónico o contraseña incorrectos" } } }
				: undefined,
		);
		renderLogin();
		await userEvent.type(screen.getByLabelText("Correo Institucional UNSCH"), "alguien@unsch.edu.pe");
		await userEvent.type(screen.getByLabelText("Contraseña"), "Incorrecta1");
		await userEvent.click(screen.getByRole("button", { name: "Iniciar Sesión" }));
		expect(await screen.findByRole("alert")).toHaveTextContent("Correo electrónico o contraseña incorrectos");
		expect(screen.getByLabelText("Contraseña")).toHaveValue("");
		expect(screen.getByLabelText("Correo Institucional UNSCH")).toHaveValue("alguien@unsch.edu.pe");
	});

	it("el bloqueo muestra los minutos restantes", async () => {
		mockFetch((url) =>
			url.endsWith("/auth/login")
				? {
						status: 423,
						body: { error: { code: "ACCOUNT_LOCKED", message: "Cuenta bloqueada temporalmente por intentos fallidos.", retryAfterSeconds: 840 } },
					}
				: undefined,
		);
		renderLogin();
		await userEvent.type(screen.getByLabelText("Correo Institucional UNSCH"), "alguien@unsch.edu.pe");
		await userEvent.type(screen.getByLabelText("Contraseña"), "Incorrecta1");
		await userEvent.click(screen.getByRole("button", { name: "Iniciar Sesión" }));
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Cuenta bloqueada temporalmente por intentos fallidos. Intenta nuevamente en 14 minutos.",
		);
	});

	it("'Accesos de Prueba' autocompleta el formulario sin enviarlo", async () => {
		const fetchMock = mockFetch((url) => (url.endsWith("/demo/accounts") ? { status: 200, body: DEMO } : undefined));
		renderLogin();
		expect(await screen.findByRole("heading", { name: "Accesos de Prueba" })).toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: /Carlos A\. Mendoza P\./ }));
		expect(screen.getByLabelText("Correo Institucional UNSCH")).toHaveValue("medico.general.demo@unsch.edu.pe");
		expect(screen.getByLabelText("Contraseña")).toHaveValue("Demo2026medico");
		expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/auth/login"))).toBe(false);
	});

	it("sin cuentas demo (404) no aparece el panel", async () => {
		const fetchMock = mockFetch(() => ({ status: 404 }));
		renderLogin();
		await waitFor(() => expect(fetchMock).toHaveBeenCalled());
		expect(screen.queryByRole("heading", { name: "Accesos de Prueba" })).not.toBeInTheDocument();
	});

	it("éxito → navega a la página de inicio del rol", async () => {
		mockFetch((url) => (url.endsWith("/auth/login") ? { status: 200, body: SESSION } : undefined));
		const { router } = renderLogin();
		await userEvent.type(screen.getByLabelText("Correo Institucional UNSCH"), "estudiante1.demo@unsch.edu.pe");
		await userEvent.type(screen.getByLabelText("Contraseña"), "Demo2026estudiante");
		await userEvent.click(screen.getByRole("button", { name: "Iniciar Sesión" }));
		expect(await screen.findByText("Página de inicio")).toBeInTheDocument();
		expect(router.state.location.pathname).toBe("/inicio");
	});

	it("con ?next= vuelve a la ruta pedida si el rol puede verla, y descarta rutas externas", async () => {
		mockFetch((url) => (url.endsWith("/auth/login") ? { status: 200, body: SESSION } : undefined));
		const { router } = renderLogin("/login?next=//evil.example/x");
		await userEvent.type(screen.getByLabelText("Correo Institucional UNSCH"), "estudiante1.demo@unsch.edu.pe");
		await userEvent.type(screen.getByLabelText("Contraseña"), "Demo2026estudiante");
		await userEvent.click(screen.getByRole("button", { name: "Iniciar Sesión" }));
		await waitFor(() => expect(router.state.location.pathname).toBe("/inicio"));
	});
});
