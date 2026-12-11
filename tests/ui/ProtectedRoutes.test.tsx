import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../../src/react-app/api/queryClient";
import { ToastProvider } from "../../src/react-app/components/Toast";
import { routes } from "../../src/react-app/router";
import { mockFetch } from "./utils";

function session(role: "student" | "admin" | "doctor") {
	return {
		user: {
			id: "u1",
			email: "x.demo@unsch.edu.pe",
			role,
			roleLabel: role === "admin" ? "Administrador" : "Estudiante",
			firstNames: "Ana Lucía",
			lastNames: "Ficticia Ramos",
			initials: "FR",
			subtitle: role === "admin" ? "Administradora del sistema" : "Ingeniería de Sistemas",
			code: role === "admin" ? null : "20260002",
		},
		homePath: role === "admin" ? "/admin" : "/inicio",
	};
}

function renderAt(path: string) {
	const router = createMemoryRouter(routes, { initialEntries: [path] });
	render(
		<QueryClientProvider client={queryClient}>
			<ToastProvider>
				<RouterProvider router={router} />
			</ToastProvider>
		</QueryClientProvider>,
	);
	return router;
}

afterEach(() => {
	queryClient.clear();
	vi.unstubAllGlobals();
});

describe("Rutas protegidas (FR-005, FR-012, CHK008)", () => {
	it("sin sesión redirige a /login con next", async () => {
		mockFetch((url) =>
			url.endsWith("/auth/session")
				? { status: 401, body: { error: { code: "UNAUTHENTICATED", message: "Tu sesión terminó." } } }
				: undefined,
		);
		const router = renderAt("/admin");
		expect(await screen.findByRole("button", { name: "Iniciar Sesión" })).toBeInTheDocument();
		expect(router.state.location.pathname).toBe("/login");
		expect(router.state.location.search).toBe("?next=%2Fadmin");
	});

	it("un rol no autorizado ve 'No tienes permiso para ver esta página'", async () => {
		mockFetch((url) => (url.endsWith("/auth/session") ? { status: 200, body: session("student") } : undefined));
		renderAt("/admin");
		expect(await screen.findByText("No tienes permiso para ver esta página")).toBeInTheDocument();
		expect(screen.getByRole("navigation", { name: "Menú principal" })).toBeInTheDocument();
	});

	it("la agenda es solo del médico", async () => {
		mockFetch((url) => (url.endsWith("/auth/session") ? { status: 200, body: session("student") } : undefined));
		renderAt("/agenda");
		expect(await screen.findByText("No tienes permiso para ver esta página")).toBeInTheDocument();
	});

	it("el médico entra a la agenda desde su menú", async () => {
		mockFetch((url) => (url.endsWith("/auth/session") ? { status: 200, body: session("doctor") } : undefined));
		renderAt("/agenda");
		expect(await screen.findByRole("heading", { name: "Agenda de Citas" })).toBeInTheDocument();
		const nav = screen.getByRole("navigation", { name: "Menú principal" });
		expect(within(nav).getByRole("link", { name: "Agenda de Citas" })).toHaveAttribute("href", "/agenda");
	});

	it("con sesión muestra la estructura común con el usuario y su menú", async () => {
		mockFetch((url) => (url.endsWith("/auth/session") ? { status: 200, body: session("doctor") } : undefined));
		renderAt("/inicio");
		expect(await screen.findByRole("heading", { name: /Bienvenido\(a\), Ana/ })).toBeInTheDocument();
		expect(screen.getByText("Ficticia Ramos, Ana Lucía")).toBeInTheDocument();
		const nav = screen.getByRole("navigation", { name: "Menú principal" });
		expect(within(nav).getByRole("link", { name: "Agenda de Citas" })).toBeInTheDocument();
	});

	const ADMIN_PAGES = ["usuarios", "horarios", "correo", "penalidades", "farmacia", "reportes"];

	it.each(["student", "doctor"].flatMap((role) => ADMIN_PAGES.map((page) => [role, page] as const)))(
		"el rol %s no puede ver /admin/%s",
		async (role, page) => {
			mockFetch((url) => (url.endsWith("/auth/session") ? { status: 200, body: session(role as "student") } : undefined));
			renderAt(`/admin/${page}`);
			expect(await screen.findByText("No tienes permiso para ver esta página")).toBeInTheDocument();
		},
	);

	it("el inicio del administrador es su panel", async () => {
		mockFetch((url) => (url.endsWith("/auth/session") ? { status: 200, body: session("admin") } : undefined));
		const router = renderAt("/inicio");
		expect(await screen.findByRole("heading", { name: "Panel de Control Administrativo" })).toBeInTheDocument();
		expect(router.state.location.pathname).toBe("/admin");
		const crumbs = within(screen.getByRole("navigation", { name: "Migas de pan" })).getAllByRole("listitem");
		expect(crumbs.map((item) => item.textContent)).toEqual(["Panel Administrativo"]);
	});

	it("las migas del administrador empiezan en su panel", async () => {
		mockFetch((url) => (url.endsWith("/auth/session") ? { status: 200, body: session("admin") } : undefined));
		renderAt("/admin/usuarios");
		const crumbs = within(await screen.findByRole("navigation", { name: "Migas de pan" }));
		expect(crumbs.getByRole("link", { name: "Panel Administrativo" })).toHaveAttribute("href", "/admin");
		expect(crumbs.getByText("Usuarios")).toHaveAttribute("aria-current", "page");
		expect(crumbs.queryByText("Inicio")).not.toBeInTheDocument();
	});

	it("el estudiante tiene el botón del asistente en sus páginas", async () => {
		mockFetch((url) => (url.endsWith("/auth/session") ? { status: 200, body: session("student") } : undefined));
		renderAt("/inicio");
		expect(await screen.findByRole("button", { name: "Asistente" })).toBeInTheDocument();
	});

	it.each(["doctor", "admin"] as const)("el rol %s no ve el asistente", async (role) => {
		mockFetch((url) => (url.endsWith("/auth/session") ? { status: 200, body: session(role) } : undefined));
		renderAt("/perfil");
		await screen.findByRole("navigation", { name: "Menú principal" });
		expect(screen.queryByRole("button", { name: "Asistente" })).not.toBeInTheDocument();
	});

	it("cerrar sesión vacía la caché y vuelve al login", async () => {
		let loggedOut = false;
		mockFetch((url) => {
			if (url.endsWith("/auth/session"))
				return loggedOut
					? { status: 401, body: { error: { code: "UNAUTHENTICATED", message: "Tu sesión terminó." } } }
					: { status: 200, body: session("admin") };
			if (url.endsWith("/auth/logout")) {
				loggedOut = true;
				return { status: 204 };
			}
			return undefined;
		});
		const router = renderAt("/inicio");
		await userEvent.click(await screen.findByRole("button", { name: "Cerrar sesión" }));
		expect(await screen.findByRole("button", { name: "Iniciar Sesión" })).toBeInTheDocument();
		expect(router.state.location.pathname).toBe("/login");
		expect(queryClient.getQueryData(["session"])).toBeUndefined();
	});
});
