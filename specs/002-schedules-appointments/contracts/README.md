# Contratos de la API (feature 002)

Base `/api/v1`, OpenAPI 3.1. Sesión, CSRF, formato de error y componentes compartidos son los de la
feature 001 (`../../001-base-access-user-admin/contracts/`).

| Archivo | Contenido | CU / RF |
|---|---|---|
| [schedules.openapi.yaml](./schedules.openapi.yaml) | Plantillas, agenda, cierres | CU-15 (RF21) |
| [availability.openapi.yaml](./availability.openapi.yaml) | Especialidades, médicos y disponibilidad | CU-04 (RF08) |
| [appointments.openapi.yaml](./appointments.openapi.yaml) | Reservar, cancelar, reprogramar, historial, inicio | CU-05–CU-08 (RF07, RF09, RF10, RF12) |

## Códigos de error nuevos

| Código | HTTP | Mensaje |
|---|---|---|
| `SLOT_TAKEN` | 409 | "El horario seleccionado acaba de ser reservado. Elige otro." |
| `SLOT_UNAVAILABLE` | 409 | "Ese horario ya no está disponible. Elige otro." |
| `APPOINTMENT_OVERLAP` | 409 | "Ya tienes una cita en esa fecha y hora." (con la cita) |
| `SPECIALTY_LIMIT` | 409 | "Ya tienes una cita activa en esta especialidad." (con la cita) |
| `APPOINTMENT_NOT_MODIFIABLE` | 409 | "Esta cita ya no se puede modificar." |
| `APPOINTMENT_CHANGED` | 409 | "La cita cambió. Recárgala antes de continuar." |
| `PENALTY_ACTIVE` | 403 | "No puedes reservar hasta el {fecha}: {motivo}." |
| `SCHEDULE_OVERLAP` | 409 | "El horario se cruza con otra programación: {detalle}." |
| `SCHEDULE_CHANGED` | 409 | "La programación cambió. Recárgala antes de guardar." |
| `APPOINTMENTS_AFFECTED` | 409 | "Hay citas afectadas. Revísalas y confirma." (con `affected`) |

El cuerpo de error añade dos propiedades opcionales: `appointment` (la que provoca el conflicto) y
`affected` (lista para confirmar).

## Cambios en contratos de la feature 001

`POST /admin/users/{id}/status` y `PATCH /admin/users/{id}` aceptan `confirmedAppointmentIds`
(arreglo) y pueden responder `409 APPOINTMENTS_AFFECTED` cuando se suspende, desactiva o cambia la
especialidad de un médico. El motivo que ve el estudiante es `reason` (estado) o el texto fijo "El
médico cambió de especialidad." (FR-012).

## Matriz de permisos

`E` estudiante · `M` médico · `A` administrador. Sin sesión: `401`; rol no listado: `403`.

| Operación | Método y ruta | E | M | A |
|---|---|:-:|:-:|:-:|
| Especialidades y médicos | `GET /specialties` | ✓ | | ✓ |
| Disponibilidad | `GET /availability` | ✓ | | ✓ |
| Inicio del estudiante | `GET /me/dashboard` | ✓ | | |
| Listar / ver citas propias | `GET /me/appointments`, `GET /me/appointments/{id}` | ✓ | | |
| Reservar | `POST /me/appointments` | ✓ | | |
| Cancelar / reprogramar | `POST /me/appointments/{id}/cancel`, `…/reschedule` | ✓ | | |
| Catálogos de agenda | `GET /admin/schedule-catalogs` | | | ✓ |
| Plantillas | `GET, POST /admin/schedules`, `PATCH /admin/schedules/{id}`, `POST …/deactivate` | | | ✓ |
| Agenda semanal con ocupantes | `GET /admin/agenda` | | | ✓ |
| Cierres | `GET, POST /admin/closures`, `POST /admin/closures/{id}/reopen` | | | ✓ |
| Reabrir un bloque | `POST /admin/blocks/{id}/reopen` | | | ✓ |

Una cita ajena responde `404 NOT_FOUND`, para no revelar que existe (SC-009).
