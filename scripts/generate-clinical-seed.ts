/** Escribe `seed/seed-clinical.sql` (ignorado por git). */
import { writeFileSync } from "node:fs";
import { buildClinicalSeed } from "./clinical-seed";

const lines = buildClinicalSeed(Date.now());
writeFileSync("seed/seed-clinical.sql", `-- Generado por scripts/generate-clinical-seed.ts. NO PUBLICAR EN PRODUCCIÓN.\n${lines.join("\n")}\n`, "utf8");
console.log(`seed/seed-clinical.sql generado: ${lines.length} sentencias.`);
