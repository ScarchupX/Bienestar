import "@fontsource-variable/source-serif-4";
import "@fontsource-variable/source-sans-3";
import "./styles/index.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { setSessionEndedHandler } from "./api/client";
import { queryClient } from "./api/queryClient";
import { ToastProvider } from "./components/Toast";
import { loginPathFor, router } from "./router";

// Un 401 (o una cuenta suspendida o desactivada) en cualquier llamada vacía la caché y reemplaza el
// historial con el login, para que "Atrás" no muestre páginas protegidas (FR-006, T067).
setSessionEndedHandler((error) => {
	queryClient.clear();
	const aviso = error.code === "UNAUTHENTICATED" ? undefined : error.code;
	void router.navigate(loginPathFor(new URL(window.location.href), aviso), { replace: true });
});

createRoot(document.getElementById("root")!).render(
	<StrictMode>
		<QueryClientProvider client={queryClient}>
			<ToastProvider>
				<RouterProvider router={router} />
			</ToastProvider>
		</QueryClientProvider>
	</StrictMode>,
);
