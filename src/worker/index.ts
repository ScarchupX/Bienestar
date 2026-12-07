/** Punto de entrada del Worker: la API en /api/v1 (el resto lo sirven los Static Assets) y el cron. */
import { createApp } from "./app";
import { scheduled } from "./scheduled";

// `app.request` se mantiene para las pruebas; el runtime usa `fetch` y `scheduled`.
const app = Object.assign(createApp(), { scheduled });

export default app;
