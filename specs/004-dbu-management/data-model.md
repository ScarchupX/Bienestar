# Modelo de datos: feature 004

Instantes en milisegundos UTC; plazos en hora de Lima. Migraciones: `0006` (tablas y columnas,
generada con Drizzle y revisada), `0007` (manual: triggers de inventario, borrado y revocación, lotes
iniciales y corte de inasistencias) y
`0008` (manual: triggers de notificación).

## Penalidades

### `penalidad` (existe; se añaden columnas)

| Columna | Regla |
|---|---|
| `revoked_at`, `revoked_by`, `revoke_reason` | Las tres juntas o ninguna, obligatorias si está `revoked`; motivo de 10 a 500 caracteres (la revocación automática usa un texto fijo). Lo imponen triggers y no un `CHECK`, para no recrear la tabla |
| `first_cita_id`, `second_cita_id` | FK `cita`; las dos citas de origen, escritas al crear y sin cambios después. Nulas solo en penalidades anteriores a esta feature |
| `completed_at` | Instante en que la tarea la marcó Cumplida; autor siempre el Sistema, igual que en la creación (FR-008) |

Estados: `active` → `completed` (cron) · `active` → `revoked` (administrador, o deshacer una falta).
No hay otras transiciones ni borrado. Revocar exige además `ends_at > now`; al leer (lista, totales y
reportes), una `active` con `ends_at <= now` es Cumplida.

### `inasistencia` (nueva)

| Columna | Regla |
|---|---|
| `cita_id` PK | FK `cita` |
| `estudiante_id` | FK `estudiante` |
| `cycle` | `AAAA-1` o `AAAA-2`, según la fecha de la cita en Lima |
| `origin` | `doctor` \| `system` |
| `state` | `pending` \| `countable` \| `justified` \| `forgiven` \| `undone` |
| `penalidad_id` | FK `penalidad`; nulo si no sancionó o si su penalidad se revocó al deshacer una falta |
| `marked_at` | Instante de la marca |
| `confirmed_at`, `confirmed_by` | Confirmación del administrador; no se sobrescriben |
| `resolved_at`, `resolved_by`, `note` | Justificación o perdón; nota solo visible al administrador (FR-007a) |

Índice: (`estudiante_id`, `cycle`, `state`).

Transiciones:

```text
marca del médico → countable        marca del sistema → pending
pending → countable (confirmar) | justified (justificar)
countable sin penalidad → justified
countable con penalidad → forgiven (revocar la penalidad)
countable → undone (el médico deshace)      undone → countable (vuelve a marcar)
justified, forgiven: no cambian al deshacer ni al volver a marcar
```

### `control_inasistencia` (nueva)

`id` PK (`CHECK = 1`), `enabled_at`. Una sola fila, escrita por `0007` con el instante de instalación.
Solo generan `inasistencia` las citas con `starts_at >= enabled_at` (FR-001).

## Notificaciones

### `notificacion` (nueva)

| Columna | Regla |
|---|---|
| `id` PK, `usuario_id` | Destinatario |
| `type` | `appointment_booked`, `appointment_cancelled`, `appointment_rescheduled`, `reschedule_required`, `appointment_reminder`, `penalty`, `penalty_revoked`, `email_failed` |
| `data` | JSON con los datos del momento: paciente, código, fecha, médico, especialidad, consultorio, motivo DBU; en penalidades, días e inicio y fin; sin datos clínicos ni notas de justificación |
| `dedupe_key` | Única, nula salvo en recordatorios |
| `created_at`, `read_at` | `read_at` nulo = no leída |

Índice: (`usuario_id`, `created_at`).

### `notificacion_salida` (nueva)

| Columna | Regla |
|---|---|
| `notificacion_id` PK | FK `notificacion` |
| `status` | `pending` \| `sending` \| `sent` \| `simulated` \| `failed` |
| `to_email`, `subject`, `body_text`, `error`, `processed_at` | Se completan al procesar (FR-014) |

Es la cola del canal correo, por eso no guarda el canal; el aviso en la aplicación es la propia
`notificacion` (FR-014).

Preferencia: `reschedule_required` usa `appointment_rescheduled`; `penalty_revoked` usa `penalty`;
`email_failed` nunca se envía por correo.

## Farmacia

### `medicamento` (existe)

Se usan `code`, `name`, `presentation`, `min_stock`. `stock`, `lot` y `expires_at` quedan sin uso
(research R7); las altas nuevas escriben `0`, `''`, `0`.

Columna nueva `version` (`INTEGER NOT NULL DEFAULT 1`): sube en cada edición del catálogo; editar con
una versión anterior responde 409 (FR-015). Los movimientos de stock no la cambian.

### `lote_medicamento` (nueva)

`id`, `medicamento_id` FK, `number`, `quantity` (`CHECK >= 0`), `expires_at`, `created_at`.
Único: (`medicamento_id`, `number`).

Derivados al leer: disponible = suma de `quantity` con `expires_at > now`; stock mínimo si
disponible ≤ `min_stock`; por vencer si `quantity > 0`, no ha vencido y vence en menos de 90 días;
vencido en alerta si `quantity > 0` y `expires_at <= now`. Un medicamento está en alerta si cumple
alguna de las tres.

### `dispensacion` (nueva, solo inserción)

`id`, `receta_id` FK, `request_id` único, `actor_id`, `created_at`.

### `movimiento_inventario` (nueva, solo inserción)

| Columna | Regla |
|---|---|
| `id`, `medicamento_id`, `lote_id` | FK |
| `type` | `in` \| `dispense` \| `writeoff` |
| `quantity` | Positiva en `in`, negativa en las demás (`CHECK`) |
| `balance` | Existencias del medicamento tras el movimiento (`CHECK >= 0`) |
| `dispensacion_id`, `item_position` | Solo en `dispense`: ítem de `detalle_receta` |
| `reason` | Obligatorio en `writeoff` |
| `request_id` | Único cuando no es nulo (ingresos y bajas) |
| `actor_id`, `created_at` | `actor_id` nulo solo en la carga inicial |

Entregado por ítem = −suma de sus movimientos. Estado de la receta: Pendiente, Dispensada
parcialmente o Dispensada.

## Triggers (1–3 en 0008; 4–7 en 0007)

1. `cita`: alta; paso a `cancelled` o `reschedule_required`; y reprogramación, es decir, queda
   `scheduled` y cambió `bloque_id` o venía de `reschedule_required` → `notificacion` (research R4).
2. `penalidad`: alta y revocación → `notificacion`.
3. `notificacion`: alta → `notificacion_salida` si corresponde.
4. `receta`: impide anular si existe una `dispensacion` (`PRESCRIPTION_DISPENSED`).
5. `movimiento_inventario` y `dispensacion`: sin `UPDATE` ni `DELETE`.
   (Además: índice por `status` en `notificacion_salida`; `movimiento_inventario` exige
   `dispensacion_id` e `item_position` si y solo si el tipo es `dispense`.)
6. `penalidad` e `inasistencia`: sin `DELETE`.
7. `penalidad`, antes de insertar y de actualizar: aborta si los campos de revocación no cumplen su
   regla.
