# Reportes (solo `admin`)

Entrada común: `from`, `to` (fechas de Lima; máximo un año; 400 con el campo si no cumplen) y
`format=csv` opcional.

| Ruta | Filtros | Respuesta | FR |
|---|---|---|---|
| `GET /admin/reports/appointments` | `specialtyId?`, `doctorId?`, `status?` | `{ total, byStatus, bySpecialty, byDoctor, rows: [{ code, startsAt, specialty, doctor, status }] }` | FR-022, FR-025 |
| `GET /admin/reports/absences` | — | `{ absences: { total, pending, countable, justified, untracked }, penaltiesByStatus, students, rows: [{ studentCode, fullName, days, startsAt, endsAt, status }] }` | FR-023, FR-025 |
| `GET /admin/reports/consumption` | — | `{ rows: [{ code, name, presentation, dispensed, writtenOff }] }` | FR-023 |

Las filas de citas no llevan datos del estudiante y las del padrón no llevan especialidad (FR-025).
El CSV tiene las mismas filas y filtros que la pantalla (SC-007); el de inasistencias antepone un bloque
con `absences`, `penaltiesByStatus` y `students`, y una fila vacía. La versión imprimible es una ruta de
la aplicación que usa la respuesta JSON y añade título, periodo, filtros, fecha y autor.

## Qué cuenta cada reporte (fechas de Lima)

- Citas: por la fecha de la cita.
- Inasistencias: citas en `no_show` por la fecha de la cita. `justified` incluye `forgiven`; `untracked`
  son las que no tienen fila en `inasistencia`.
- Penalidades: por su fecha de inicio, con el estado actual (una `active` ya vencida es `completed`). Una fila por penalidad; `students` cuenta
  estudiantes distintos.
- Consumo: por la fecha del movimiento.
