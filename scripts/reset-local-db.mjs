// Borra la D1 local (multiplataforma) antes de volver a aplicar migraciones y seed.
import { rmSync } from "node:fs";

rmSync(".wrangler/state/v3/d1", { recursive: true, force: true });
console.log("D1 local borrada.");
