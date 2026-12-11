import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf-8")) as {
	version: string;
};

// El servidor de desarrollo usa el asistente simulado, salvo con ASSISTANT_REMOTE=true (feature 005, research R2).
const realAssistant = process.env.ASSISTANT_REMOTE === "true";

export default defineConfig(({ command }) => ({
	plugins: [
		react(),
		tailwindcss(),
		cloudflare({
			remoteBindings: realAssistant,
			// Al compilar no se toca nada: el despliegue usa las variables de wrangler.jsonc.
			config: command === "serve" ? { vars: { ASSISTANT_ENABLED: String(realAssistant) } } : undefined,
		}),
	],
	resolve: {
		alias: { "@shared": fileURLToPath(new URL("./src/shared", import.meta.url)) },
	},
	// Versión visible en el pie de la barra lateral (research R19).
	define: { __APP_VERSION__: JSON.stringify(pkg.version) },
}));
