import js from "@eslint/js";
import globals from "globals";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
	{
		ignores: [
			"dist",
			"coverage",
			".wrangler",
			"node_modules",
			"worker-configuration.d.ts",
			"migrations",
			"seed/seed.sql",
			"seed/seed-schedule.sql",
			"specs",
			".specify",
			".claude",
			"docs",
		],
	},
	{
		extends: [js.configs.recommended, ...tseslint.configs.recommended],
		files: ["**/*.{ts,tsx,js,mjs}"],
		languageOptions: {
			ecmaVersion: 2022,
			globals: { ...globals.browser, ...globals.node },
		},
		rules: {
			// Constitución VII: `any` explícito requiere justificación en la revisión.
			"@typescript-eslint/no-explicit-any": "error",
			"@typescript-eslint/no-unused-vars": [
				"error",
				{ argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
			],
		},
	},
	{
		files: ["src/react-app/**/*.{ts,tsx}", "tests/ui/**/*.{ts,tsx}"],
		extends: [jsxA11y.flatConfigs.recommended],
		plugins: {
			"react-hooks": reactHooks,
			"react-refresh": reactRefresh,
		},
		rules: {
			...reactHooks.configs.recommended.rules,
			"react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
		},
	},
);
