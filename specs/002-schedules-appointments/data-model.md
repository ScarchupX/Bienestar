# Fase 1 — Modelo de datos (feature 002)

Convenciones de la feature 001: tablas con nombre de entidad en español, columnas en inglés, `id`
texto (UUID), instantes en **milisegundos UTC** (sufijo `_at`), booleanos `0/1` con `CHECK`, sin
borrado físico. Los valores guardados van en inglés (constitución II); la interfaz muestra etiquetas en
español.

## Relaciones

```text
especialidad 1─* medico 1─* horario_atencion 1─* bloque_horario 1─0..1 cita (activa)
consultorio  1─* horario_atencion, bloque_horario        estudiante 1─* cita 1─* historial_cambio_cita
cierre_horario 1─* bloque_horario                        estudiante 1─* penalidad
```

## especialidad (existente: columnas nuevas)

| Columna | Tipo | Reglas |
|---|---|---|
| `weekdays` | integer | máscara 1=lun … 64=dom, `0..127` |
| `opens_minute`, `closes_minute` | integer | minuto del día en Lima, `0..1440`, múltiplos de 30 |

La migración las añade con `ALTER TABLE` (escrita a mano para no recrear la tabla) y actualiza las
filas existentes. `seed-data.ts` las incluye. `schedule_info` se mantiene como texto visible.

| Especialidad | `weekdays` | Minutos | `bookable` |
|---|---|---|---|
| Medicina General | 31 | 480–1080 | 1 |
| Odontología | 31 | 480–960 | 1 |
| Psicología y Psicopedagogía | 63 | 510–1020 | 1 |
| Nutrición y Dietética | 21 | 540–780 | 1 |
| Tópico de Urgencias | 127 | 0–1440 | 0 |

## consultorio (lista fija, cargada por migración)

`id` PK · `name` único · `location`. Sin edición en esta feature.

## horario_atencion (plantilla semanal por médico)

| Columna | Tipo | Reglas |
|---|---|---|
| `id` | text | PK |
| `medico_id` | text | FK `medico` |
| `consultorio_id` | text | FK `consultorio` |
| `weekdays` | integer | `1..63` (lun–sáb) |
| `shift` | text | `morning` (`end_minute <= 780`) o `afternoon` (`start_minute >= 780`) |
| `start_minute`, `end_minute` | integer | múltiplos de 30, `start < end`, hora civil de Lima |
| `valid_from_at`, `valid_to_at` | integer | 00:00 Lima del primer día y del siguiente al último; máx. 6 meses |
| `generated_until_at` | integer | límite exclusivo ya generado |
| `deactivated_at` | integer | nulo = vigente |
| `version` | integer | control optimista |
| `created_at`, `created_by`, `updated_at` | | auditoría |

- Validación en servidor: días y rango dentro de los de la especialidad del médico; médico activo.
- Triggers `horario_atencion_no_overlap_{insert,update}`: abortan con `SCHEDULE_CROSS` si otra plantilla
  vigente del mismo médico **o** consultorio comparte días (`a.weekdays & b.weekdays`), minutos y
  vigencia.

## bloque_horario (instancia de 30 minutos)

| Columna | Tipo | Reglas |
|---|---|---|
| `id` | text | PK |
| `horario_id` | text | FK `horario_atencion` |
| `medico_id`, `consultorio_id` | text | FK |
| `starts_at`, `ends_at` | integer | `ends_at = starts_at + 1800000` |
| `status` | text | `open` \| `closed` |
| `cierre_id` | text | FK `cierre_horario`, nulo |
| `retired_at` | integer | ya no pertenece a la plantilla; no se ofrece |

- Únicos parciales `WHERE retired_at IS NULL`: `(medico_id, starts_at)` y
  `(consultorio_id, starts_at)`.
- Índice `(medico_id, starts_at)`.
- Estado expuesto (derivado): `occupied` si tiene cita activa; `unavailable` si está cerrado, retirado,
  ya empezó o el médico no está activo; si no, `available`.

## cierre_horario

`id` · `medico_id` (nulo = todos, feriado) · `starts_at`, `ends_at` · `reason` (5–200) ·
`created_at`, `created_by` · `reopened_at`.

Al crear un cierre se marcan `closed` los bloques del rango. El generador aplica los cierres no
reabiertos a los bloques nuevos.

## cita

| Columna | Tipo | Reglas |
|---|---|---|
| `id` | text | PK |
| `code` | text | único, `C-AAAA-NNNNN` |
| `estudiante_id`, `medico_id`, `especialidad_id` | text | FK |
| `bloque_id` | text | FK; en reprogramación requerida conserva el último |
| `consultorio_id` | text | FK (copia del bloque) |
| `starts_at`, `ends_at` | integer | copia del bloque |
| `status` | text | `scheduled`, `attended`, `cancelled`, `no_show`, `reschedule_required` |
| `reason` | text | motivo de consulta, nulo o ≤ 300 |
| `rules_accepted_at` | integer | obligatorio |
| `rescheduled` | integer | 0/1 (etiqueta "Reprogramada") |
| `dbu_reason` | text | obligatorio si `status = 'reschedule_required'` |
| `cancelled_at`, `cancelled_by`, `cancel_reason` | | obligatorios si `cancelled`; motivo 5–300 |
| `cancel_late`, `cancel_counts` | integer | 0/1; `cancel_counts = 0` si venía de reprogramación requerida |
| `version`, `created_at`, `updated_at` | integer | |

**Restricciones**

- `UNIQUE (bloque_id) WHERE status IN ('scheduled','attended','no_show')` → RN08.
- `UNIQUE (estudiante_id, starts_at) WHERE status IN ('scheduled','attended','no_show')` → RN07
  (cruces).
- Triggers `cita_one_active_per_specialty_{insert,update}` (cuando `NEW.status = 'scheduled'`):
  abortan con `RN07_SPECIALTY` si hay otra cita del estudiante en la especialidad que esté en
  `reschedule_required`, o `scheduled` con `starts_at > NEW.updated_at`.
- Trigger `cita_no_delete`.
- Índices `(estudiante_id, starts_at)` y `(medico_id, starts_at)`.

**Transiciones**

```text
(reserva) ─► scheduled ─► cancelled             (estudiante; tardía si faltan < 24 h)
             scheduled ─► scheduled             (reprogramar: cambia bloque, rescheduled = 1)
             scheduled ─► reschedule_required   (DBU: cierre, cambio de agenda o de médico)
             scheduled ─► attended | no_show    (features 003/004; aquí solo datos demo)
reschedule_required ─► scheduled                (estudiante reprograma; nunca tardío)
reschedule_required ─► cancelled                (estudiante; no tardía, no cuenta)
```

| Valor guardado | Etiqueta en pantalla |
|---|---|
| `scheduled` | Programada |
| `attended` | Atendida |
| `cancelled` | Cancelada |
| `no_show` | Inasistencia |
| `reschedule_required` | Reprogramación requerida |

Solo las citas con `starts_at > ahora` se pueden cancelar o reprogramar, salvo las de reprogramación
requerida, que no caducan.

## historial_cambio_cita (solo inserción)

`id` · `cita_id` FK · `type` (`booked`, `rescheduled`, `cancelled`,
`reschedule_required`) · `occurred_at` · `actor_id` FK `usuario` · `from_starts_at`,
`to_starts_at` · `from_medico_id`, `to_medico_id` · `late` 0/1 · `detail` (motivo). Triggers que
impiden `UPDATE` y `DELETE`.

## Tablas de apoyo

- **contador_cita**: `year` PK, `last_number`.
- **penalidad**: `id`, `estudiante_id` FK, `reason`, `status` (`active`, `completed`, `revoked`),
  `days`, `starts_at`, `ends_at`, `created_at`. Activa para reservar si
  `status = 'active' AND starts_at <= ahora < ends_at`. La feature 004 la gestiona.
- **guardia_operacion**: `ok INTEGER NOT NULL CHECK (ok = 1)`; solo dentro de un batch (research R6).

## Auditoría de la agenda (FR-038)

Los cambios de plantillas y cierres se registran en `evento_seguridad` (feature 001) con tipos nuevos
`SCHEDULE_CREATED`, `SCHEDULE_UPDATED`, `SCHEDULE_DEACTIVATED`, `CLOSURE_CREATED`,
`CLOSURE_REOPENED`; usuario afectado = médico (nulo en feriados). Los cambios de citas van en
`historial_cambio_cita`.
