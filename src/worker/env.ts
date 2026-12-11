/** Tipos de bindings y validación de la configuración de entornos (FR-008, research R15). */
import type { Role } from "@shared/roles";
import type { AiBinding } from "./assistant/workers-ai-assistant";
import type { EmailBinding } from "./email/cloudflare-email-sender";

export interface Bindings {
	DB: D1Database;
	APP_ENV: string;
	DEMO_MODE: string;
	/** Correo real (research R6): sin `"true"` los correos van a la bandeja simulada. */
	EMAIL_ENABLED?: string;
	EMAIL_FROM?: string;
	EMAIL?: EmailBinding;
	/** Asistente virtual (feature 005): sin `"true"` responde el adaptador simulado. */
	ASSISTANT_ENABLED?: string;
	AI?: AiBinding;
}

export type AppEnvName = "local" | "demo" | "production";

export interface AppConfig {
	appEnv: AppEnvName;
	demoMode: boolean;
}

export class ConfigError extends Error {}

const APP_ENVS: readonly AppEnvName[] = ["local", "demo", "production"];

/**
 * Lee APP_ENV y DEMO_MODE. Producción con modo demostración es una configuración prohibida:
 * publicaría credenciales conocidas (FR-036a, SC-010).
 */
export function getConfig(env: Bindings): AppConfig {
	const appEnv = env.APP_ENV as AppEnvName;
	if (!APP_ENVS.includes(appEnv)) {
		throw new ConfigError(`APP_ENV inválido: "${env.APP_ENV}"`);
	}
	if (env.DEMO_MODE !== "true" && env.DEMO_MODE !== "false") {
		throw new ConfigError(`DEMO_MODE inválido: "${env.DEMO_MODE}"`);
	}
	const demoMode = env.DEMO_MODE === "true";
	if (appEnv === "production" && demoMode) {
		throw new ConfigError("APP_ENV=production no admite DEMO_MODE=true");
	}
	return { appEnv, demoMode };
}

/** Usuario autenticado cargado por `requireSession`. */
export interface AuthUser {
	id: string;
	email: string;
	role: Role;
	firstNames: string;
	lastNames: string;
}

export interface AuthContext {
	sessionId: string;
	user: AuthUser;
}

export interface AppEnv {
	Bindings: Bindings;
	Variables: {
		config: AppConfig;
		auth: AuthContext;
	};
}
