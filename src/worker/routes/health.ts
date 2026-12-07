import { Hono } from "hono";
import type { AppEnv } from "../env";

/** Estado del servicio y versión desplegada (contrato getHealth). Público. */
export const healthRoutes = new Hono<AppEnv>().get("/health", (c) =>
	c.json({ status: "ok" as const, version: __APP_VERSION__, environment: c.get("config").appEnv }),
);
