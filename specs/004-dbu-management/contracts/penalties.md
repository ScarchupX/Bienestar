# Penalidades, inasistencias y panel (solo `admin`)

| Método y ruta | Entrada | Respuesta | Errores | FR |
|---|---|---|---|---|
| `GET /admin/dashboard` | — | `{ students, doctors: { active, onShiftToday }, today: { total, attended, pending }, pharmacyAlerts }` | — | FR-021 |
| `GET /admin/penalties` | `status?`, `page` | `{ counts: { total, active, completed, revoked }, items: [{ id, student: { fullName, studentCode }, appointments: [{ code, specialty, startsAt }], reason, days, startsAt, endsAt, status, revocation: { at, by, reason } \| null }], meta: { page, pageSize, total, totalPages } }` | — | FR-006 |
| `POST /admin/penalties/:id/revoke` | `{ reason }` (10–500) | penalidad | 400, 404, 409 `PENALTY_NOT_ACTIVE` | FR-007 |
| `GET /admin/absences` | `page` | `{ items: [{ appointmentId, code, student, specialty, doctor, startsAt, state: "pending" \| "countable" }], meta }` | — | FR-001a |
| `POST /admin/absences/:appointmentId/confirm` | — | `{ penaltyCreated }` | 404, 409 `ABSENCE_ALREADY_RESOLVED` | FR-001a, FR-002 |
| `POST /admin/absences/:appointmentId/justify` | `{ reason }` (10–500) | 204 | 400, 404, 409 `ABSENCE_ALREADY_RESOLVED` | FR-001a |

`today` cuenta las citas de hoy programadas, atendidas y en inasistencia (no las canceladas ni las que
esperan reprogramación); `pending` son las programadas. `onShiftToday` cuenta médicos activos con un
bloque abierto hoy.

`reason` y `revocation.reason` nunca salen por rutas de estudiante o médico (FR-007a).

`appointments` sale de `first_cita_id` y `second_cita_id` (vacío en penalidades anteriores a esta
feature). `status` y `counts` tratan como `completed` una `active` ya vencida; revocarla responde 409.
