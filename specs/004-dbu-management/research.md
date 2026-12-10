# Investigación y decisiones: feature 004

Entrada: [spec.md](./spec.md), `docs/PROMPTS.md` (indicaciones de los analistas, 004-g) y el código de
las features 001–003. No quedan puntos "NEEDS CLARIFICATION".

## R1. Dos tareas programadas

- **Decisión**: `*/15 * * * *` (inasistencias automáticas, recordatorios, cola de correo) y
  `0 5 * * *` (00:00 Lima: cumplir penalidades y, como hoy, extender bloques y borrar borradores).
  `scheduled` elige por `controller.cron`. Cada paso va en su propio `try/catch` con `safe-log`.
- **Idempotencia**: solo sentencias de conjunto condicionadas por estado; el recordatorio tiene una
  clave única.
- **Razón**: indicación de los analistas; el plan gratuito limita CPU y consultas por invocación.
  Las penalidades terminan a las 00:00 de Lima, así que la tarea diaria cumple SC-002.
- **Descartado**: Queues (infraestructura extra, sin necesidad).

## R2. Inasistencia como registro propio

- **Decisión**: tabla `inasistencia` (una por cita) con origen (`doctor`, `system`) y estado
  (`pending`, `countable`, `justified`, `forgiven`, `undone`). La crean solo dos puntos: la marca del
  médico (`attendance.ts`) y la tarea programada; confirmar, justificar y revocar la actualizan.
  Deshacer una `countable` la deja en `undone`; no se borra (FR-008).
- **Sin carga inicial**: las inasistencias anteriores no tienen fila y por eso no sancionan.
- **Corte** (FR-001): `control_inasistencia` tiene una sola fila con el instante de instalación, que
  escribe la migración 0007. Ni el médico ni la tarea crean fila para una cita con `starts_at` anterior;
  la tarea tampoco cambia su estado. La semilla de demostración y las pruebas ponen el corte en 0.
- **Decisión del administrador** (FR-005): deshacer o volver a marcar no toca una fila `justified` o
  `forgiven`; la cita cambia, la fila no.
- **Cambios en la 003** (FR-001): el médico solo marca hasta el fin del plazo de 3 días y no puede
  deshacer una marca `system`; `agenda.ts` ajusta `canMarkNoShow` y `canUndoNoShow`.
- **Descartado**: columnas en `cita` (mezcla estado de la cita con su resolución disciplinaria).

## R3. Penalidad creada en la misma operación

- **Decisión**: una función `penaltyStatements(studentId)` se añade al `batch` de cada hecho que vuelve
  computable una falta (marca del médico, confirmación del administrador, deshacer que libera la otra
  falta). Toma las 2 computables más antiguas del mismo ciclo en un solo
  `INSERT ... SELECT`: lee y escribe a la vez dentro del `batch`, que D1 serializa; no hace falta guarda.
- **Razón**: atómico (sin penalidad a medias) e inmediato (SC-001), sin depender del cron.
- **Fechas** (FR-002): `ends_at` es exclusivo, las 00:00 de Lima del día siguiente al trigésimo. Una
  penalidad encadenada empieza en el `ends_at` anterior, que ya es medianoche, y dura 30 días exactos.
- **Bloqueo**: `getActivePenalty` muestra el fin de la última penalidad encadenada.
- **Deshacer** (FR-005): si la penalidad está Activa y `ends_at > now`, se revoca y se pone nulo el
  `penalidad_id` de ambas faltas; si está vencida, Cumplida o Revocada no cambia.
- **Citas de origen** (FR-003): van en `penalidad` (`first_cita_id`, `second_cita_id`), porque el enlace
  desde `inasistencia` se libera al revocar por deshacer.

## R4. Notificaciones creadas por la base de datos

- **Decisión**: triggers sobre `cita` (alta; paso a `cancelled` o `reschedule_required`; queda
  `scheduled` con otro `bloque_id` o viniendo de `reschedule_required`) y sobre `penalidad` (alta y
  revocación) insertan en `notificacion` los datos de ese momento
  como JSON. Otro trigger encola el correo en `notificacion_salida` si la preferencia lo permite
  (sin fila de preferencia = activada). El texto lo arma una función compartida al leer y al enviar.
- **Razón**: cubre todas las rutas que hoy cambian citas (`appointments.ts`, `affected.ts`, cierres,
  bajas de médico) sin tocarlas una por una, y es atómico con la operación.
- **Descartado**: añadir sentencias en cada servicio (fácil de olvidar en una ruta nueva).
- **Consecuencia**: las semillas y las pruebas que insertan citas también generan notificaciones.

## R5. Recordatorio

- **Decisión**: `INSERT OR IGNORE` de las citas `scheduled` que empiezan entre `now+23h` y `now+24h`,
  con clave única `reminder:{cita}:{starts_at}`. Se excluyen las reservadas o reprogramadas con menos
  de 24 h (último cambio en `historial_cambio_cita`, o `created_at`).
- **Límite**: si el cron falla más de 1 hora, esos recordatorios no se envían (se respeta la ventana de
  FR-010).

## R6. Envío de correo

- **Decisión**: se mantiene el puerto `EmailSender`. El adaptador simulado es el existente
  `OutboxEmailSender` (tabla `correo_simulado`, ya visible en el panel); hace el papel de
  "ConsoleOutboxSender" de los analistas sin duplicarlo. Nuevo `CloudflareEmailSender`
  (`env.EMAIL.send({ to, from, subject, text })`, binding `send_email`), solo si
  `EMAIL_ENABLED=true`. Los correos de activación y restablecimiento no cambian en esta feature.
- **Cola**: `notificacion_salida` guarda el estado (`pending`, `sending`, `sent`, `simulated`,
  `failed`) y el error. La procesa la tarea de 15 minutos, en lotes de 40; el fallo nunca toca la
  operación original (FR-014). No hay reintento: una fila que quede en `sending` pasa a `failed`.
- **Alerta**: cada fallo crea una notificación `email_failed` para cada administrador, con
  destinatario, tipo y error, sin datos de la cita.
- **Requisito externo**: el envío real exige plan Workers Paid y dominio verificado; el binding queda
  comentado en `wrangler.jsonc`.

## R7. Inventario por lotes

- **Decisión**: `lote_medicamento`, `movimiento_inventario` (solo inserción) y `dispensacion`. El stock
  disponible se calcula al leer (lotes no vencidos), porque vencer no es un evento.
- **Columnas antiguas** de `medicamento` (`stock`, `lot`, `expires_at`): dejan de leerse y quedan en la
  tabla. Quitarlas obliga a reconstruir una tabla con claves foráneas en D1.
  `shortcut: columnas muertas, retirarlas en una migración de limpieza`.
- **Migración**: cada medicamento con stock crea su lote inicial y un movimiento de ingreso sin autor.
  La semilla clínica debe insertar lotes.
- **Saldo** del kardex: existencias totales del medicamento (incluidas las vencidas no dadas de baja);
  la suma de movimientos es igual a esas existencias (SC-006).

## R8. Dispensación

- **Decisión**: el servidor reparte por lote (primero el que vence antes) y aplica un `batch` con
  guardas (receta vigente, no exceder lo recetado, lote con existencias y sin vencer). `requestId`
  único evita dobles entregas. Un trigger impide anular una receta con entregas (FR-019a).
- **Búsqueda**: `POST` con código de receta y de estudiante (no quedan en la URL ni en registros); la
  misma respuesta si no existe o no coincide. Se audita en `auditoria_clinica` (`viewed` o `denied`).
- **Rol**: las dos rutas usan `requireClinicalRole("admin", "prescription")`, sin un `requireRole`
  anterior, para que el rechazo quede auditado. `canAnnul` es falso si hay una dispensación.

## R9. Reportes y CSV

- **Decisión**: consultas SQL agregadas; la misma función alimenta pantalla, CSV (generado en el
  Worker, UTF-8 con un solo BOM; el de inasistencias antepone los totales al padrón) e impresión (página con
  CSS de impresión). Gráficos: barras con HTML y CSS, sin librerías.
- `toCsv` vive en `src/shared/csv.ts` porque también la usa el kardex. El `'` se antepone solo a celdas
  de texto que empiecen por `= + - @`, tabulador o retorno de carro; los números (las salidas del kardex
  son negativas) no se alteran.
- Medido en T051: con ~25 000 citas, armar el CSV en el Worker cuesta ~90 ms de CPU. El de citas se
  concatena en SQL, un trozo por mes (Lima es UTC-5 todo el año); los demás se arman en memoria.
- `shortcut: la pantalla y la impresión del reporte de citas cargan todas las filas; paginarlas si un año
  real excede la CPU del plan` (no medible en local).

## R10. Receta impresa sin diagnóstico (FR-019c)

- Se quita `primaryDiagnosis` del tipo, de la consulta de `loadPrintable` y de
  `PrescriptionPrintPage`, con sus pruebas.
