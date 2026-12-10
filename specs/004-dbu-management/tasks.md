---
description: "Lista de tareas de la feature 004: gestión administrativa de la DBU"
---

# Tareas: Gestión administrativa de la DBU

**Entrada**: documentos de diseño en `specs/004-dbu-management/`

**Estado**: Aprobadas (2026-12-08)

**Prerrequisitos**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/README.md), [quickstart.md](./quickstart.md)

**Pruebas**: TDD obligatorio. En cada fase las tareas de pruebas van primero y deben **fallar** antes
de implementar.

**Organización**: por historia de usuario. Cada descripción empieza con el RF/CU (y RN) que la
justifica; `FR-xxx` remite a la [spec](./spec.md) y `Rn` a [research.md](./research.md).

## Formato: `[ID] [P?] [Historia] RF/CU/RN — Descripción`

- **[P]**: se puede hacer en paralelo (archivos distintos, sin dependencias pendientes).
- **[US1]…[US7]**: historia de usuario de la spec.
- Al cerrar cada fase: `npm run check` sin errores.
- Reglas para todas las tareas: sin dependencias nuevas; interfaz y mensajes en español (Perú), código
  en inglés; colores solo con tokens; cada ruta con `requireSession` y `requireRole` (las de recetas del administrador, con `requireClinicalRole`); entradas
  validadas con Zod de `src/shared/schemas/`; toda escritura de varias tablas en un único `batch`
  (`runStatements`, `guardStatement`); las reglas de tiempo se evalúan en el servidor en hora de Lima
  (`src/shared/datetime.ts`) y los servicios reciben `now`; ningún dato clínico ni nota de
  justificación en errores o `console`; datos de prueba ficticios.

---

## Fase 1: Preparación

- [X] T001 RF22 / CU-16 — Ejecutar `npm install && npm run check` en la rama `004-dbu-management` antes de cambiar nada y anotar cualquier fallo previo
- [X] T002 RF14, RF15, RF24 / CU-10, CU-18 — Tras confirmarlo con los analistas, registrar en `specs/004-dbu-management/spec.md` (Clarificaciones y requisitos): penalidad encadenada de 30 días exactos y fin visible de la última (FR-003); deshacer una falta no cambia una penalidad Cumplida o Revocada (FR-005); recordatorio perdido si la tarea falla más de 1 hora (FR-010); saldo del kardex = existencias totales, vencidas incluidas (FR-020, SC-006); el lote vence al terminar su día de vencimiento (FR-016)

---

## Fase 2: Base común

**⚠️ CRÍTICO**: ninguna historia empieza antes de cerrar esta fase.

- [X] T003 [P] RF15, RF24 / CU-10, CU-18 — Crear `tests/worker/dbu-constraints.test.ts` con SQL directo según data-model: `penalidad` e `inasistencia` no admiten `DELETE`; `revoked_at`, `revoked_by`, `revoke_reason` "las tres juntas o ninguna, obligatorias si está `revoked`", motivo de 10 a 500, al insertar y al actualizar; `control_inasistencia` tiene una sola fila (`id = 1`) con `enabled_at`; `inasistencia.origin` `doctor|system` y `state` `pending|countable|justified|forgiven|undone`; `lote_medicamento.quantity >= 0` y único (`medicamento_id`, `number`); `movimiento_inventario` positivo en `in`, negativo en `dispense` y `writeoff`, `balance >= 0`, `reason` obligatorio en `writeoff`, `request_id` único si no es nulo; `movimiento_inventario` y `dispensacion` sin `UPDATE` ni `DELETE`; anular una receta con `dispensacion` aborta con `PRESCRIPTION_DISPENSED`; ejecutar de nuevo la carga de la migración (importada como texto) deja un lote y un movimiento `in` sin autor por cada medicamento con stock
- [X] T004 RF14, RF15, RF24, RF13 / CU-10, CU-11, CU-18 — Añadir en `src/worker/db/schema.ts` las columnas `revoked_at`, `revoked_by`, `revoke_reason`, `first_cita_id`, `second_cita_id` (FK `cita`, nulables) y `completed_at` de `penalidad` y `version` (`INTEGER NOT NULL DEFAULT 1`) de `medicamento`, y las tablas `control_inasistencia`, `inasistencia`, `notificacion`, `notificacion_salida`, `lote_medicamento`, `dispensacion` y `movimiento_inventario` con **todas** las columnas (incluidas `confirmed_at` y `confirmed_by` de `inasistencia`), `CHECK`, claves e índices de data-model (sin `CHECK` nuevo en `penalidad`: su regla de revocación va en triggers, T005; `notificacion.type` con sus 8 valores; `notificacion_salida.status` `pending|sending|sent|simulated|failed`); generar `migrations/0006_*.sql` con `npm run db:generate` y revisar que solo tenga `CREATE` y `ALTER TABLE ADD COLUMN` (sin recrear `penalidad`, `medicamento` ni `cita`)
- [X] T005 RF24, RF15 / CU-18, CU-10 — Crear `migrations/0007_*.sql` con `npx drizzle-kit generate --custom`: triggers 4 a 7 de data-model, la fila de `control_inasistencia` con el instante de instalación y la carga de lote inicial (`number` = `medicamento.lot`) y movimiento `in` por cada medicamento con `stock > 0`; actualizar `insertPenalty` en `tests/worker/schedule-helpers.ts` para llenar los tres campos de revocación (con un usuario existente) cuando `status` es `revoked`, hasta que pase T003 y `booking-penalty.test.ts` siga pasando
- [X] T006 [P] RF14, RF15, RF24, RF22 / CU-10, CU-16, CU-18 — Crear `src/shared/csv.ts` (`toCsv` según R9, recibe filas como arreglos: BOM UTF-8, comillas, `'` solo en celdas de texto peligrosas, números sin alterar) con `tests/worker/csv.test.ts`, y `src/shared/schemas/dbu.ts` (revocación y justificación "10 a 500"; medicamento con `code`, `name`, `presentation`, `minStock` entero ≥ 0, y `version` al editar; lote con `requestId`, `number`, `quantity` entera positiva, `expiresOn` futura; baja con `requestId` y `reason` obligatorio; búsqueda con `code` y `studentCode`; entrega con `requestId` e ítems `{ position, quantity ≥ 1 }`; reportes con `from`, `to`, `to ≥ from`, máximo un año) y sus casos en `tests/worker/schemas.test.ts`, primero las pruebas
- [X] T007 [P] RF14, RF15, RF24 / CU-10, CU-18 — Añadir a `src/shared/errors.ts` con mensaje en español: `PENALTY_NOT_ACTIVE`, `ABSENCE_ALREADY_RESOLVED`, `MEDICATION_CODE_TAKEN`, `MEDICATION_CHANGED` (409, "El medicamento cambió. Recárgalo antes de guardar."), `LOT_EXPIRY_MISMATCH`, `LOT_EMPTY`, `PRESCRIPTION_NOT_FOUND` ("No se encontró una receta con esos datos"), `PRESCRIPTION_ANNULLED`, `PRESCRIPTION_DISPENSED`, `DISPENSE_EXCEEDS_PENDING`, `INSUFFICIENT_STOCK`
- [X] T008 [P] RF14, RF24 / CU-10, CU-18 — Crear `tests/worker/dbu-helpers.ts` sobre `schedule-helpers.ts` y `clinical-helpers.ts`: inasistencia con origen, estado y ciclo dados; fijar el corte de `control_inasistencia` (0 por defecto en las pruebas que usan citas pasadas); lote con existencias y vencimiento; receta con ítems para un estudiante; lectura de `notificacion` y `movimiento_inventario`

**Punto de control**: `npm run check` en verde.

---

## Fase 3: US1 — Sancionar automáticamente las inasistencias (P1) 🎯 MVP

**Meta**: la segunda falta computable del ciclo crea la penalidad; las citas sin registrar quedan por
confirmar; las vencidas pasan a Cumplida.

**Prueba independiente**: marcar la segunda falta de un estudiante y ver que no puede reservar.

### Pruebas primero

- [X] T009 [P] [US1] RF15 / CU-10 · RN03, RN04 — `tests/worker/penalties.test.ts` (FR-002, FR-003, FR-005, R3): 1 falta no sanciona; la 2.ª del mismo ciclo crea 1 penalidad `active` ligada a ambas, con `first_cita_id` y `second_cita_id`; julio y agosto no suman; una falta ya sancionada no vuelve a contar; `ends_at` = 00:00 de Lima siguiente al día 30 contado desde el día siguiente y `penaltyMessage` muestra ese día 30; la encadenada empieza en el `ends_at` anterior y dura 30 días; `getActivePenalty` devuelve el fin de la última; deshacer revoca la `active`, pone nulo el `penalidad_id` de ambas faltas y conserva las citas de origen; no cambia una `completed`, `revoked` o `active` con `ends_at <= now`; dos hechos simultáneos crean una sola
- [X] T010 [P] [US1] RF14 / CU-09, CU-10 · RN06 — Ampliar `tests/worker/attendance.test.ts` y `agenda.test.ts` (FR-001, R2): la marca del médico crea `inasistencia` `doctor`/`countable`; pasado el plazo de 3 días el médico recibe `NO_SHOW_NOT_ALLOWED` y `canMarkNoShow` es falso; una marca `system` no puede deshacerse y `canUndoNoShow` es falso; deshacer deja `undone` y volver a marcar la recupera; la marca de una cita anterior al corte no crea `inasistencia`; deshacer y volver a marcar una falta `justified` o `forgiven` no cambia su estado ni sanciona
- [X] T011 [P] [US1] RF14, RF15 / CU-10 — Ampliar `tests/worker/scheduled.test.ts` (FR-001, FR-004, R1): el cron `*/15` marca como `no_show` con `inasistencia` `system`/`pending` las citas `scheduled` sin llegada ni consulta vencido el plazo (límite exacto de las 00:00 de Lima), no sanciona, no toca las demás ni las anteriores al corte y es idempotente; el cron `0 5` pasa a `completed` las penalidades con `ends_at <= now` y guarda `completed_at`, sigue extendiendo bloques y borrando borradores; un paso que falla no impide los siguientes; actualizar las llamadas existentes para pasar `cron`

### Implementación

- [X] T012 [US1] RF15 / CU-10 · RN04 — En `src/worker/services/penalties.ts` añadir `penaltyStatements(db, studentId, now)` (2 `countable` sin penalidad más antiguas del mismo ciclo, con guarda; escribe `first_cita_id` y `second_cita_id`) y hacer que `getActivePenalty` devuelva el fin de la última encadenada; crear `src/shared/penalties.ts` con ciclo `AAAA-1|AAAA-2`, fechas de FR-002 y etiquetas; en `src/shared/errors.ts`, `penaltyMessage` formatea `endsAt - 1` (lo usan reserva, reprogramación e inicio), hasta que pasen los casos de creación, fechas y bloqueo de T009
- [X] T013 [US1] RF14 / CU-09 · RN06 — En `src/worker/services/attendance.ts` y `agenda.ts`: crear, deshacer y volver a marcar la `inasistencia` en el mismo batch, añadir `penaltyStatements`, revocar la penalidad al deshacer solo si está `active` y `ends_at > now` (liberando ambas faltas), no cambiar las `justified` ni `forgiven`, limitar la marca al plazo de 3 días, no crear `inasistencia` para citas anteriores al corte y bloquear deshacer las `system`, hasta que pasen T010 y los casos de deshacer de T009
- [X] T014 [US1] RF14, RF15 / CU-10 — Crear `src/worker/services/absences.ts` (marcado automático en sentencias de conjunto, solo citas con `starts_at >= control_inasistencia.enabled_at`) y reorganizar `src/worker/scheduled.ts` por `controller.cron` con `try/catch` y `logError` por paso (el de cumplimiento guarda `completed_at`); en `wrangler.jsonc` poner `"crons": ["*/15 * * * *", "0 5 * * *"]` con su comentario, hasta que pase T011

**Punto de control**: US1 funciona sola; `npm run check`.

---

## Fase 4: US2 — Revisar y revocar penalidades (P1)

**Meta**: tarjetas, filtro, revocación y resolución de faltas por el administrador.

**Prueba independiente**: revocar una penalidad Activa y ver que el estudiante vuelve a reservar.

### Pruebas primero

- [X] T015 [P] [US2] RF14, RF15 / CU-10 · RN09 — `tests/worker/admin-penalties.test.ts` según [contracts/penalties.md](./contracts/penalties.md): conteos, filtro por estado, orden y páginas de 10; revocar exige motivo 10–500, deja autor y fecha, pasa las faltas a `forgiven` y permite reservar; `PENALTY_NOT_ACTIVE` si ya no está activa o está vencida; una `active` vencida se lista y cuenta como Cumplida; las citas de origen salen de `first_cita_id` y `second_cita_id`, también tras revocar al deshacer; justificar una falta confirmada conserva `confirmed_at` y `confirmed_by`; `GET /admin/absences` lista las `pending`, las `countable` del ciclo en curso y las de ciclos anteriores con otra `pending` de ese ciclo; confirmar hace computable y sanciona si es la 2.ª; justificar la excluye; `ABSENCE_ALREADY_RESOLVED`; estudiante y médico reciben 403; el motivo no aparece en ninguna ruta de estudiante o médico; las citas del estudiante traen `justified` verdadero solo con la cita en `no_show` y la falta `justified` o `forgiven` (FR-007a)
- [X] T016 [P] [US2] RF15 / CU-10 — `tests/ui/PenaltiesSection.test.tsx`: cuatro tarjetas, filtro, mensaje sin resultados, modal "Revocar penalidad" que exige motivo y no cambia al cerrarlo, sin botón en Cumplidas y Revocadas, confirmar y justificar faltas; en `tests/ui/AppointmentsPage.test.tsx`, la etiqueta "Inasistencia justificada"

### Implementación

- [X] T017 [US2] RF15 / CU-10 · RN09 — En `src/worker/services/penalties.ts` y `absences.ts` el listado, la revocación, la confirmación y la justificación (guardas de concurrencia; revocar exige `ends_at > now`; estado Cumplida calculado al leer; citas de origen desde `penalidad`; `confirmed_at` y `confirmed_by` al confirmar); crear `src/worker/routes/admin-penalties.ts` y registrarlo en `src/worker/app.ts`; añadir `justified` en `src/shared/appointments.ts` y `src/worker/services/appointments.ts`, hasta que pase T015
- [X] T018 [US2] RF15 / CU-10 — Crear `src/react-app/api/penalties.ts`, `src/react-app/pages/admin/PenaltiesSection.tsx` y `AbsencesList.tsx` (reutilizar `KpiCard`, `Dialog`, `Pagination`, `StatusChip`, `TextAreaField`, `EmptyState`; la fecha de fin se muestra como `ends_at - 1`) y añadir la sección con enlace propio y en el índice en `src/react-app/pages/AdminPanelPage.tsx`, sin mover las existentes; mostrar "Inasistencia justificada" en `src/react-app/components/AppointmentStatusChips.tsx` (FR-007a), hasta que pase T016

**Punto de control**: US1 y US2; `npm run check`.

---

## Fase 5: US3 — Avisos de citas y sanciones (P1)

**Meta**: aviso en la campana y por correo, con recordatorio y alerta de fallos.

**Prueba independiente**: reservar, reprogramar y cancelar y ver tres avisos y tres correos simulados.

### Pruebas primero

- [X] T019 [P] [US3] RF13 / CU-11 — `tests/worker/notification-triggers.test.ts` (FR-009, FR-011, R4): una notificación por reserva, cancelación (del estudiante y de la DBU), reprogramación, "Reprogramación requerida", creación y revocación de penalidad, con los datos del momento, incluido el nombre del paciente; reprogramar a la misma hora con otro médico avisa una vez; **ninguna** al marcar o deshacer llegada o inasistencia, al cambiar solo el consultorio ni al guardar consulta; la fila de salida `pending` respeta la preferencia (sin fila = activada) y `reschedule_required` y `penalty_revoked` usan las de `appointment_rescheduled` y `penalty`; sin notas ni datos clínicos
- [X] T020 [P] [US3] RF13 / CU-11 — `tests/worker/notification-jobs.test.ts` (FR-010, FR-013, FR-014, R5, R6): un solo recordatorio para citas entre `now+23h` y `now+24h` aunque el cron se repita; ninguno si se reservó o reprogramó con menos de 24 h, si está cancelada o ya empezó; con `EMAIL_ENABLED=true` y un binding falso se usa el adaptador real; con `EMAIL_ENABLED` distinto de `true` los correos van a `correo_simulado` y quedan `simulated`; con un adaptador que falla o un correo vacío o inválido quedan `failed` con error, la operación original no cambia y cada administrador recibe `email_failed`; una fila en `sending` pasa a `failed`; lotes de 40; `email_failed` no se envía
- [X] T021 [P] [US3] RF13 / CU-11 — `tests/worker/me-notifications.test.ts` según [contracts/notifications.md](./contracts/notifications.md): `unread`, orden, páginas, título y mensaje con paciente, médico, especialidad, fecha, hora de Lima y consultorio; marcar una y todas; la ajena responde 404
- [X] T022 [P] [US3] RF13 / CU-11 — `tests/ui/NotificationBell.test.tsx`: contador, bandeja con leídas y no leídas distinguibles por texto, "Marcar todas como leídas", estado vacío "No tienes notificaciones" y uso con teclado (Escape cierra)

### Implementación

- [X] T023 [US3] RF13 / CU-11 — Crear `migrations/0008_*.sql` (`drizzle-kit generate --custom`) con los triggers 1, 2 y 3 de data-model (la reprogramación se detecta por `bloque_id` o salida de `reschedule_required`, no por la hora), hasta que pase T019
- [X] T024 [P] [US3] RF13 / CU-11 — Crear `src/shared/notifications.ts`: tipos y `renderNotification(type, data)` (título y mensaje en español; fechas en hora de Lima; el paciente sale de `data` y el fin de una penalidad se muestra como `ends_at - 1`)
- [X] T025 [US3] RF13 / CU-11 — Primero la prueba `tests/worker/cloudflare-email-sender.test.ts` (con un binding falso envía `to`, `from`, `subject` y `text`); después crear `src/worker/email/cloudflare-email-sender.ts` (`env.EMAIL.send({ to, from: env.EMAIL_FROM, subject, text })`, implementa `EmailSender`), añadir `EMAIL?`, `EMAIL_ENABLED?`, `EMAIL_FROM?` en `src/worker/env.ts` y en `wrangler.jsonc` el binding `send_email` comentado con sus requisitos (plan Paid y dominio verificado)
- [X] T026 [US3] RF13 / CU-11 — Crear `src/worker/services/email-queue.ts` (lote de 40; estado `sending` antes de un envío real; simulado en un solo batch; alerta a administradores) y `src/worker/services/notifications.ts` (recordatorios con `dedupe_key` `reminder:{cita}:{starts_at}`), y llamarlos desde el cron `*/15` en `src/worker/scheduled.ts`, hasta que pase T020
- [X] T027 [US3] RF13 / CU-11 — En `src/worker/services/notifications.ts` la lectura y el marcado; crear `src/worker/routes/me-notifications.ts` y registrarlo en `src/worker/app.ts`, hasta que pase T021
- [X] T028 [US3] RF13 / CU-11 — Crear `src/react-app/api/notifications.ts` (refresco cada 60 s y al recuperar el foco) y conectar `src/react-app/layout/NotificationBell.tsx`, hasta que pase T022; ajustar las pruebas de `tests/ui/` que esperan la campana vacía

**Punto de control**: las tres historias P1; `npm run check`.

---

## Fase 6: US4 — Inventario de la farmacia (P2)

**Meta**: catálogo, lotes, alertas, bajas y kardex.

**Prueba independiente**: ingresar dos lotes, ver alertas y kardex y dar de baja uno.

### Pruebas primero

- [X] T029 [P] [US4] RF24 / CU-18 · RN12 — `tests/worker/pharmacy.test.ts` según [contracts/pharmacy.md](./contracts/pharmacy.md): alta y edición, `MEDICATION_CODE_TAKEN`; editar con una `version` anterior responde 409 `MEDICATION_CHANGED` sin cambiar nada; búsqueda `q` por código o nombre y filtro `alert`; disponible = lotes no vencidos; stock mínimo si disponible ≤ mínimo; 89 días alerta y 90 no; un lote vencido con existencias es alerta y sin existencias no; mismo número de lote suma si coincide el vencimiento y si no `LOT_EXPIRY_MISMATCH`; vencimiento pasado rechazado; baja con motivo, `LOT_EMPTY`; `requestId` repetido no duplica; saldo del kardex = suma de movimientos; CSV; 403 para otros roles
- [X] T030 [P] [US4] RF23, RF24 / CU-17, CU-18 · RN12 — Ampliar `tests/worker/prescriptions.test.ts` y `consultations.test.ts` (FR-017, FR-019b): `lowStock` y `expired` salen de los lotes y `lowStock` es verdadero con disponible igual al mínimo; no se receta un medicamento con todas sus existencias vencidas; sí uno sin existencias o con algún lote vigente; actualizar `insertMedication` en `tests/worker/clinical-helpers.ts` para crear lotes
- [X] T031 [P] [US4] RF24 / CU-18 — `tests/ui/PharmacySection.test.tsx`: lista con lotes, búsqueda y filtro por alerta, alertas con texto además de color, ingreso, baja con motivo, kardex y aviso al editar un medicamento que cambió

### Implementación

- [X] T032 [US4] RF24 / CU-18 · RN12 — Crear `src/shared/pharmacy.ts` (alertas de stock mínimo, por vencer y vencido con existencias; tipos) y `src/worker/services/pharmacy.ts` (las altas escriben `stock = 0`, `lot = ''`, `expires_at = 0` con comentario `shortcut:` de R7; vencimiento al terminar el día de Lima; la edición se condiciona a `version` y la incrementa; CSV del kardex con `toCsv` de `src/shared/csv.ts`), `src/worker/routes/admin-pharmacy.ts` registrado en `src/worker/app.ts`, hasta que pase T029
- [X] T033 [US4] RF23, RF24 / CU-17, CU-18 — En `src/worker/services/consultations.ts` (`getClinicalCatalogs`) y `prescriptions.ts` (`assertMedications`, `medicationGuard`) leer de `lote_medicamento`, con `lowStock` = disponible ≤ `min_stock`; comprobar con búsqueda que nadie lee `medicamento.stock`, `lot` ni `expires_at`, hasta que pase T030
- [X] T034 [P] [US4] RF24 / CU-18 — En `scripts/clinical-seed.ts` insertar lotes y movimientos ficticios (bajo mínimo, por vencer, vencido) y ampliar `tests/worker/seed.test.ts`
- [X] T035 [US4] RF24 / CU-18 — Crear `src/react-app/api/pharmacy.ts`, `src/react-app/pages/admin/PharmacySection.tsx` y `KardexDialog.tsx` y añadir la sección en `src/react-app/pages/AdminPanelPage.tsx`; la edición envía `version` y ante `MEDICATION_CHANGED` muestra el mensaje y recarga, hasta que pase T031

**Punto de control**: `npm run check`.

---

## Fase 7: US5 — Dispensar una receta (P2)

**Meta**: abrir la receta con dos códigos y descontar stock sin ver datos clínicos.

**Depende de**: US4.

**Prueba independiente**: entregar parcialmente y completar una receta de demostración.

### Pruebas primero

- [X] T036 [P] [US5] RF23, RF24 / CU-17, CU-18 · RNF05 — `tests/worker/dispensing.test.ts` (FR-019, FR-019a, FR-026, R8): misma respuesta 404 si no existe o no coincide el estudiante; sin diagnóstico, historial ni indicaciones; parcial y total con primero el lote que vence antes y nunca uno vencido; exceder lo pendiente o el stock no registra nada; anulada; `requestId` repetido; dos entregas simultáneas no dejan stock negativo; no se anula una receta con entregas y su `canAnnul` es falso; `viewed` y `denied` en `auditoria_clinica`, incluido el rechazo por rol; `dispenseStatus` visible a médico y estudiante; 403 para otros roles
- [X] T037 [P] [US5] RF23 / CU-17 · RNF05 — En `tests/ui/PrescriptionPrintPage.test.tsx` y `tests/worker/prescriptions.test.ts`: la receta imprimible no incluye diagnóstico (FR-019c)
- [X] T038 [P] [US5] RF24 / CU-18 — `tests/ui/DispenseDialog.test.tsx`: pide ambos códigos, muestra recetado, entregado y pendiente, errores por ítem y no repite el envío con doble pulsación

### Implementación

- [X] T039 [US5] RF24 / CU-18 — Crear `src/worker/services/dispensing.ts` y añadir `POST /admin/prescriptions/lookup` y `/:id/dispense` a `src/worker/routes/admin-pharmacy.ts`, ambas con `requireClinicalRole("admin", "prescription")` y sin un `requireRole` anterior que corte antes de auditar; en `src/worker/services/prescriptions.ts` mapear `PRESCRIPTION_DISPENSED` al anular y en `clinical-record.ts` y `src/shared/clinical.ts` añadir `dispenseStatus` (`pending|partial|complete`) y hacer `canAnnul` falso si hay dispensación, hasta que pase T036
- [X] T040 [US5] RF23 / CU-17 · RNF05 — Quitar `primaryDiagnosis` de `src/shared/clinical.ts`, de `loadPrintable` en `src/worker/services/prescriptions.ts` y de `src/react-app/pages/print/PrescriptionPrintPage.tsx` y los fixtures de `tests/ui/`, hasta que pase T037
- [X] T041 [US5] RF23, RF24 / CU-17, CU-18 — Crear `src/react-app/pages/admin/DispenseDialog.tsx`, abrirlo desde `PharmacySection.tsx` y mostrar el estado de entrega en `src/react-app/components/PrescriptionCard.tsx`, hasta que pase T038

**Punto de control**: `npm run check`.

---

## Fase 8: US6 — Panel de control (P2)

**Meta**: las cuatro tarjetas del prototipo.

**Prueba independiente**: comparar las tarjetas con usuarios, citas de hoy y alertas.

- [X] T042 [P] [US6] RF22, RF24 / CU-16, CU-18 · RN12 — Primero la prueba: `tests/worker/admin-dashboard.test.ts` (FR-021): estudiantes activos, médicos activos y con bloques hoy, citas de hoy (total, atendidas, pendientes) en hora de Lima, medicamentos en alerta (stock mínimo, por vencer o vencido con existencias) contados una vez; 403 para otros roles
- [X] T043 [US6] RF22 / CU-16 — Crear `src/worker/services/dashboard.ts` y añadir `GET /admin/dashboard` en `src/worker/routes/admin-penalties.ts`, hasta que pase T042
- [X] T044 [US6] RF22 / CU-16 — Primero la prueba `tests/ui/AdminPanelPage.test.tsx` (tarjetas, "Ver ítems" lleva a farmacia, índice con las secciones); después las cuatro `KpiCard` en `src/react-app/pages/AdminPanelPage.tsx`

**Punto de control**: `npm run check`.

---

## Fase 9: US7 — Reportes (P3)

**Meta**: tres reportes en pantalla, CSV e impresión.

**Depende de**: US1 (sanciones) y US4–US5 (consumo).

**Prueba independiente**: generar los tres, exportar, imprimir y comparar totales.

### Pruebas primero

- [X] T045 [P] [US7] RF22 / CU-16 · RNF05 — `tests/worker/reports.test.ts` según [contracts/reports.md](./contracts/reports.md): filtros, totales y límites del periodo en hora de Lima, con la fecha que fija FR-022 y FR-023 para cada reporte; desglose `pending`, `countable`, `justified` (incluye `forgiven`) y `untracked`; padrón de una fila por penalidad y `students` distintos; una `active` vencida cuenta como Cumplida; rango inválido o de más de un año; periodo vacío; el CSV de inasistencias antepone el bloque de totales y una fila vacía al padrón; CSV con las mismas filas, un solo BOM UTF-8 y celdas que empiezan por `= + - @` precedidas de `'`; filas de citas sin datos del estudiante, padrón sin especialidad y nada clínico ni notas (FR-025, FR-007a); 403 para otros roles
- [X] T046 [P] [US7] RF22 / CU-16 — `tests/ui/ReportsSection.test.tsx`: periodo por defecto el mes en curso, gráfico acompañado de tabla, enlace CSV, versión imprimible con título, periodo, filtros, fecha y autor

### Implementación

- [X] T047 [US7] RF22 / CU-16 — Crear `src/shared/reports.ts` (tipos), `src/worker/services/reports.ts` (SQL agregado; CSV con `toCsv` de `src/shared/csv.ts` y comentario `shortcut:` de R9; el fin de penalidad sale como `ends_at - 1`) y `src/worker/routes/admin-reports.ts` registrado en `src/worker/app.ts`, hasta que pase T045
- [X] T048 [US7] RF22 / CU-16 — Crear `src/react-app/components/BarChart.tsx` (HTML y CSS con tokens), `src/react-app/api/reports.ts`, `src/react-app/pages/admin/ReportsSection.tsx` y `src/react-app/pages/print/ReportPrintPage.tsx`, registrar la ruta de impresión en `src/react-app/router.tsx` y la sección en `AdminPanelPage.tsx`, hasta que pase T046

**Punto de control**: `npm run check`.

---

## Fase final: Cierre

- [X] T049 [P] RF13–RF15, RF22, RF24 / CU-10, CU-11, CU-16, CU-18 · RNF04 — `tests/worker/dbu-authorization.test.ts`: recorrer cada ruta nueva sin sesión y con cada rol según la matriz de FR-026
- [X] T050 [P] RF14, RF15, RF13 / CU-10, CU-11 · RNF05 — En `scripts/generate-schedule-seed.ts` datos ficticios de FR-028: penalidades en los tres estados (con sus citas de origen y `completed_at` en las Cumplidas), un estudiante con una sola falta, faltas por confirmar, notificaciones leídas y no leídas, recetas sin dispensar; las faltas se insertan en `inasistencia` y la semilla pone `control_inasistencia.enabled_at = 0`; verificar `npm run db:reset:local`
- [X] T051 RF22 / CU-16 · RNF02 — `tests/worker/performance-dbu.test.ts`: panel y reporte de un año con ~25 000 citas y CSV, y la tarea de 15 minutos dentro de los límites de consultas; si el CSV no cabe, aplicar la salida de R9 (SC-008)
- [X] T052 RF13–RF15, RF22, RF24 / CU-10, CU-11, CU-16, CU-18 · RNF01, RNF06 — Verificación visual contra `docs/contexto/ui/05-panel-admin-farmacia.png` a 375 y 1440 px, teclado, foco y contraste; anotar en `specs/004-dbu-management/visual-review.md`
- [X] T053 [P] RF13 / CU-11 — Probar en local el disparo de los dos crons, corregir la ruta en `specs/004-dbu-management/quickstart.md` y actualizar `README.md` (crons, correo simulado y real)
- [X] T054 RF13–RF15, RF22, RF24 / CU-10, CU-11, CU-16, CU-18 — Recorrer los 11 pasos de `quickstart.md` y `npm run check && npm run build`

---

## Dependencias y orden

```text
Preparación → Base común → US1 → US2
                         ├→ US3 (los avisos de penalidad requieren US1)
                         └→ US4 → US5
US2 + US4 → US6        US1 + US5 → US7        Todas → Cierre
```

- Dentro de cada historia: pruebas, servicios, rutas, interfaz.
- Archivos compartidos que obligan a ir en serie: `app.ts`, `scheduled.ts`, `AdminPanelPage.tsx`.

## Ejecución en paralelo

| Historia | Se pueden hacer a la vez |
|---|---|
| Base | T006, T007, T008 |
| US1 | T009, T010, T011 |
| US2 | T015, T016 |
| US3 | T019–T022; T024 |
| US4 | T029–T031; T034 |
| US5 | T036–T038 |
| US7 | T045, T046 |

Con dos personas: una sigue US1 → US2 → US3 y otra US4 → US5.

## Estrategia

- **MVP**: Preparación, base común y US1: las inasistencias ya sancionan. Conviene entregar US2 en el
  mismo incremento, porque sin ella nadie puede corregir una sanción.
- **Después**: US3, US4 con US5, US6 y US7, cada una con su punto de control.
- Commit por tarea o grupo lógico, con Conventional Commits.
