import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf-8")) as {
	version: string;
};

export default defineConfig({
	resolve: {
		alias: { "@shared": fileURLToPath(new URL("./src/shared", import.meta.url)) },
	},
	define: { __APP_VERSION__: JSON.stringify(pkg.version) },
	test: {
		projects: [
			{
				// API y reglas de negocio dentro del runtime de Workers, con D1 local (research R17).
				extends: true,
				plugins: [
					cloudflareTest(async () => ({
						wrangler: { configPath: "./wrangler.jsonc" },
						// Las pruebas no necesitan sesión de Cloudflare ni gastan cupo del asistente.
						remoteBindings: false,
						miniflare: {
							bindings: {
								APP_ENV: "local",
								DEMO_MODE: "true",
								ASSISTANT_ENABLED: "false",
								TEST_MIGRATIONS: await readD1Migrations("migrations"),
							},
						},
					})),
				],
				test: {
					name: "worker",
					include: ["tests/worker/**/*.test.ts"],
					setupFiles: ["tests/worker/setup.ts"],
				},
			},
			{
				// Componentes clave con Testing Library.
				extends: true,
				plugins: [react()],
				test: {
					name: "ui",
					environment: "jsdom",
					include: ["tests/ui/**/*.test.tsx"],
					setupFiles: ["tests/ui/setup.ts"],
				},
			},
		],
	},
});
