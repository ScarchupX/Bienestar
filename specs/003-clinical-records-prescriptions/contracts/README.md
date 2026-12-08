# Contratos de la API (feature 003)

Base `/api/v1`, OpenAPI 3.1. Sesión, CSRF, formato de error y componentes compartidos son los de la
feature 001 (`../../001-base-access-user-admin/contracts/`).

| Archivo | Contenido | CU / RF |
|---|---|---|
| [agenda.openapi.yaml](./agenda.openapi.yaml) | Agenda, espera, llegada e inasistencia | CU-09 (RF11, RF14) |
| [consultations.openapi.yaml](./consultations.openapi.yaml) | Ficha, borrador, guardado y adendas | CU-12 (RF16, RF17, RF20) |
| [clinical-record.openapi.yaml](./clinical-record.openapi.yaml) | Historial, pacientes y antecedentes | CU-13, CU-14 (RF18, RF19) |
| [prescriptions.openapi.yaml](./prescriptions.openapi.yaml) | Recetas y constancias | CU-17 (RF23) |

## Códigos de error nuevos

| Código | HTTP | Mensaje |
|---|---|---|
| `CLINICAL_ACCESS_DENIED` | 403 | "No tienes acceso a esta información." |
| `ARRIVAL_NOT_ALLOWED` | 409 | "No se puede registrar la llegada de esta cita." |
| `ARRIVAL_UNDO_NOT_ALLOWED` | 409 | "La llegada ya no se puede deshacer." |
| `NO_SHOW_TOO_EARLY` | 409 | "Podrás marcar la inasistencia desde las {hora}." |
| `NO_SHOW_NOT_ALLOWED` | 409 | "No se puede marcar la inasistencia de esta cita." |
| `NO_SHOW_UNDO_NOT_ALLOWED` | 409 | "La inasistencia ya no se puede deshacer." |
| `ATTENTION_NOT_ALLOWED` | 409 | "Esta cita no tiene una llegada registrada." |
| `CONSULTATION_ALREADY_SAVED` | 409 | "La consulta de esta cita ya fue registrada." |
| `DRAFT_STALE` | 409 | "Hay una versión más nueva del borrador. Recarga la ficha antes de continuar." |
| `MEDICATION_EXPIRED` | 409 | "El medicamento {nombre} está vencido." |
| `PRESCRIPTION_WINDOW_CLOSED` | 409 | "Venció el plazo para emitir la receta complementaria." |
| `PRESCRIPTION_LIMIT` | 409 | "Esta consulta ya tiene 2 recetas complementarias vigentes." |
| `PRESCRIPTION_NOT_ANNULLABLE` | 409 | "Esta receta ya no se puede anular." |
| `ANTECEDENTS_CHANGED` | 409 | "Los antecedentes cambiaron. Revísalos antes de guardar." |

Las validaciones de la ficha usan `VALIDATION_ERROR` con `fields` y el mensaje de FR-015. Ningún
mensaje repite lo que el usuario escribió en un campo clínico.

## Cambios en contratos anteriores

- Citas del estudiante (feature 002): una cita con llegada devuelve `canCancel` y `canReschedule` en
  falso; cancelarla o reprogramarla responde `409 APPOINTMENT_NOT_MODIFIABLE`.
- `affected` (cierres y programaciones) no incluye citas con llegada; en suspensión, desactivación o
  cambio de especialidad del médico sí, aunque ya hayan empezado. Las que dejarían dos citas activas
  en una especialidad quedan canceladas en lugar de por reprogramar (FR-007).

## Matriz de permisos

`E` estudiante · `M` médico · `A` administrador. Sin sesión: `401`; rol no listado: `403
CLINICAL_ACCESS_DENIED` y queda en la auditoría.

| Operación | Método y ruta | E | M | A | Alcance de M o E |
|---|---|:-:|:-:|:-:|---|
| Agenda y espera | `GET /doctor/agenda`, `…/agenda/week`, `…/waiting` | | ✓ | | Sus citas |
| Llegada, inasistencia y deshacer | `POST /doctor/appointments/{id}/…` | | ✓ | | Sus citas; ajena: `404` |
| Ficha, borrador, guardar | `/doctor/appointments/{id}/attention`, `…/draft`, `…/consultation` | | ✓ | | Sus citas; ajena: `404`, auditada |
| Catálogos clínicos | `GET /doctor/clinical-catalogs` | | ✓ | | |
| Buscar pacientes | `GET /doctor/patients` | | ✓ | | Sus pacientes |
| Historial de un paciente | `GET /doctor/patients/{studentId}/record` | | ✓ | | Sus pacientes |
| Editar antecedentes | `PUT /doctor/patients/{studentId}/antecedents` | | ✓ | | Sus pacientes |
| Ver consulta, receta o constancia | `GET /doctor/consultations/{id}`, `…/prescriptions/{id}`, `…/rest-certificates/{id}` | | ✓ | | De sus pacientes |
| Adendas y complementarias | `POST /doctor/consultations/{id}/addenda`, `…/prescriptions` | | ✓ | | Sus consultas |
| Anular receta | `POST /doctor/prescriptions/{id}/annul` | | ✓ | | Sus recetas |
| Mi historial y mis recetas | `GET /me/clinical-record`, `/me/prescriptions`, `/me/prescriptions/{id}`, `/me/rest-certificates/{id}` | ✓ | | | Solo lo propio |
