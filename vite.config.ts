import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf-8")) as {
	version: string;
};

export default defineConfig({
	plugins: [react(), tailwindcss(), cloudflare()],
	resolve: {
		alias: { "@shared": fileURLToPath(new URL("./src/shared", import.meta.url)) },
	},
	// Versión visible en el pie de la barra lateral (research R19).
	define: { __APP_VERSION__: JSON.stringify(pkg.version) },
});
