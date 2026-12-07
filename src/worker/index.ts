/** Punto de entrada del Worker: la API en /api/v1 (el resto lo sirven los Static Assets). */
import { createApp } from "./app";

const app = createApp();

export default app;
