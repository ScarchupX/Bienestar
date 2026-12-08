# Farmacia (solo `admin`)

| Método y ruta | Entrada | Respuesta | Errores | FR |
|---|---|---|---|---|
| `GET /admin/medications` | `q?`, `alert?`, `page` | `{ items: [{ id, code, name, presentation, minStock, version, available, lowStock, lots: [{ id, number, quantity, expiresAt, expiringSoon, expired }] }], meta }` | — | FR-015–FR-017 |
| `POST /admin/medications` | `{ code, name, presentation, minStock }` | 201 medicamento | 400, 409 `MEDICATION_CODE_TAKEN` | FR-015 |
| `PUT /admin/medications/:id` | igual más `version` | medicamento | 400, 404, 409 `MEDICATION_CHANGED` \| `MEDICATION_CODE_TAKEN` | FR-015 |
| `POST /admin/medications/:id/lots` | `{ requestId, number, quantity, expiresOn }` | 201 medicamento (200 si se repite `requestId`) | 400, 404, 409 `LOT_EXPIRY_MISMATCH` | FR-018 |
| `POST /admin/lots/:id/writeoff` | `{ requestId, reason }` | medicamento | 400, 404, 409 `LOT_EMPTY` | FR-018 |
| `GET /admin/medications/:id/kardex` | `page`, `format=csv?` | `{ items: [{ createdAt, type, lotNumber, quantity, balance, reference, actor }], meta }` o CSV completo | 404 | FR-020 |
| `POST /admin/prescriptions/lookup` | `{ code, studentCode }` | `{ id, code, issuedAt, annulled, dispenseStatus, student, doctor, items: [{ position, name, presentation, prescribed, delivered, pending, available }] }` | 404 `PRESCRIPTION_NOT_FOUND` (mismo mensaje exista o no) | FR-019, FR-026 |
| `POST /admin/prescriptions/:id/dispense` | `{ requestId, code, studentCode, items: [{ position, quantity }] }` | receta como en `lookup` | 400, 404, 409 `PRESCRIPTION_ANNULLED` \| `DISPENSE_EXCEEDS_PENDING` \| `INSUFFICIENT_STOCK` | FR-019 |

La dispensación repite `code` y `studentCode` para que conocer el `id` no baste. La entrega es todo o
nada. La respuesta de recetas no incluye diagnóstico, número de historia ni indicaciones clínicas.
`expiresOn` es una fecha de Lima; el lote vence al terminar ese día.

En el CSV, `reference` es el código de la receta o el motivo, sin datos del estudiante.
