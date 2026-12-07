import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";

// Cada archivo de prueba trabaja con una D1 local con todas las migraciones aplicadas.
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
