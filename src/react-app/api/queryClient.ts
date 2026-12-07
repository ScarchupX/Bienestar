import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./client";

/** No se reintentan errores de la API con respuesta (4xx); sí una vez los de red o 5xx. */
/** Cliente único de la SPA (lo usan el router y `main.tsx`). */
export function createQueryClient(): QueryClient {
	return new QueryClient({
		defaultOptions: {
			queries: {
				staleTime: 30_000,
				refetchOnWindowFocus: false,
				retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 1,
			},
			mutations: { retry: false },
		},
	});
}

declare module "@tanstack/react-query" {
	interface Register {
		defaultError: ApiError;
	}
}

export const queryClient = createQueryClient();
