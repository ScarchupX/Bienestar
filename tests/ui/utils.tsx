import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { createMemoryRouter, RouterProvider, type RouteObject } from "react-router";
import { vi } from "vitest";
import { createQueryClient } from "../../src/react-app/api/queryClient";
import { ToastProvider } from "../../src/react-app/components/Toast";

export type FetchHandler = (url: string, init: RequestInit) => { status: number; body?: unknown } | undefined;

/** Sustituye `fetch` por respuestas JSON según la ruta; registra las llamadas. */
export function mockFetch(handler: FetchHandler) {
	const fn = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
		const url = typeof input === "string" ? input : input.toString();
		const result = handler(url, init) ?? { status: 404, body: { error: { code: "NOT_FOUND", message: "No encontrado" } } };
		return new Response(result.status === 204 ? null : JSON.stringify(result.body ?? {}), {
			status: result.status,
			headers: { "Content-Type": "application/json" },
		});
	});
	vi.stubGlobal("fetch", fn);
	return fn;
}

/** Renderiza rutas con React Query, avisos y un router en memoria. */
export function renderRoutes(routes: RouteObject[], initialPath: string) {
	const router = createMemoryRouter(routes, { initialEntries: [initialPath] });
	const queryClient = createQueryClient();
	const utils = render(
		<QueryClientProvider client={queryClient}>
			<ToastProvider>
				<RouterProvider router={router} />
			</ToastProvider>
		</QueryClientProvider>,
	);
	return { ...utils, router, queryClient };
}

export function renderPage(element: ReactElement, path = "/") {
	return renderRoutes([{ path, element }], path);
}
