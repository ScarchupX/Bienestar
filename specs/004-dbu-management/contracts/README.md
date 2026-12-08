# Contratos de la API: feature 004

Base `/api/v1`, con las convenciones de las features anteriores: sesión por cookie, rol verificado en
el servidor, entradas validadas con esquemas Zod de `src/shared/schemas/`, errores
`{ code, message, fields? }` en español, instantes en ms UTC y listas de 10 en 10 con `page`.

Sin sesión: 401. Rol no permitido: 403. Recurso ajeno o inexistente: 404.

| Archivo | Rutas |
|---|---|
| [penalties.md](./penalties.md) | Penalidades, inasistencias y panel |
| [notifications.md](./notifications.md) | Campana y bandeja |
| [pharmacy.md](./pharmacy.md) | Catálogo, lotes, kardex y dispensación |
| [reports.md](./reports.md) | Reportes y CSV |

## Cambios en contratos existentes

- Agenda del médico: `canMarkNoShow` es falso pasado el plazo; `canUndoNoShow` es falso en marcas del
  Sistema.
- Recetas (médico y estudiante): se añade `dispenseStatus` (`pending`, `partial`, `complete`); la
  versión imprimible deja de incluir `primaryDiagnosis`.
- Anular receta: nuevo 409 `PRESCRIPTION_DISPENSED`.
- Catálogo clínico: `lowStock` (disponible ≤ mínimo) y `expired` se calculan desde los lotes.
- Recetas del médico: `canAnnul` es falso si hay una dispensación.
- Citas del estudiante (lista y detalle): se añade `justified` (booleano), verdadero si la falta está
  justificada o perdonada; nunca incluye el motivo (FR-007a).
