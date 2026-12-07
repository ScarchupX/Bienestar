---
description: "Lista de tareas de la feature 002: horarios de atención y gestión de citas médicas"
---

# Tareas: Horarios de atención y gestión de citas médicas

**Entrada**: documentos de diseño en `specs/002-schedules-appointments/`

**Prerrequisitos**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/README.md), [quickstart.md](./quickstart.md)

**Pruebas**: TDD obligatorio. En cada fase las tareas de pruebas van primero y deben **fallar** antes
de implementar.

**Organización**: por historia de usuario. Cada descripción empieza con el RF/CU (y RN) que la
justifica.

## Formato: `[ID] [P?] [Historia] RF/CU/RN — Descripción`

- **[P]**: se puede hacer en paralelo (archivos distintos, sin dependencias pendientes).
- **[US1]…[US8]**: historia de usuario de la [spec](./spec.md).
- Al cerrar cada fase: `npm run check` sin errores.
- Reglas para todas las tareas: sin dependencias nuevas; interfaz y mensajes en español (Perú), código
  en inglés; colores solo con tokens; cada ruta con `requireSession` + `requireRole`; toda escritura de
  varias tablas en un único `batch`; las reglas de tiempo se evalúan en el servidor, y los servicios
  reciben `now` como parámetro para poder probarlas.

---

## Fase 1: Preparación (Setup)

- [X] T001 RF21 / CU-15 — Comprobar que `npm install && npm run check` pasa en la rama `002-schedules-appointments` antes de cambiar nada; anotar cualquier fallo previo
- [X] T002 [P] RF21 / CU-15 — Añadir `"triggers": { "crons": ["10 5 * * *"] }` en el nivel superior de `wrangler.jsonc` (00:10 en Lima; clave heredada por `env.production`)
- [X] T003 [P] RF21 / CU-15 — Añadir `seed/seed-schedule.sql` a `.gitignore` y `.prettierignore`

---

## Fase 2: Base común (Foundational)

**⚠️ CRÍTICO**: ninguna historia empieza antes de cerrar esta fase.

### Pruebas primero

- [X] T004 [P] RF09, RF10 / CU-06, CU-07 · RN02 — Ampliar `tests/worker/datetime.test.ts` (**anticipación de 24 h en America/Lima**): `limaToUtc("2026-12-10", 480)` = 13:00 UTC; ida y vuelta con `utcToLimaParts`; `limaWeekStart` devuelve el lunes también para un domingo y para instantes entre 00:00 y 05:00 UTC; `monthRange`, `addLimaDays`; `academicCycleRange` (I = enero–julio, II = agosto–diciembre, incluidos 31/07 23:30 y 01/08 00:00 de Lima); `isLateChange(startsAt, now)`: con 86 400 000 ms exactos es `false`, con 86 399 999 es `true`, cita del día siguiente a las 08:00 vista hoy a las 08:01 de Lima es tardía; los mismos resultados con la variable `TZ` del proceso distinta de Lima
- [X] T005 [P] RF21 / CU-15 · RN01 — Escribir `tests/worker/slots.test.ts` para la generación pura: lunes y miércoles 08:00–12:00 da 8 bloques de 30 min por día; solo días dentro de la vigencia y de hoy a hoy + 27; no genera bloques ya iniciados; continúa desde `generated_until_at`; marca `closed` los que caen en un cierre no reabierto (feriado incluido); turno `morning` hasta 13:00 y `afternoon` desde 13:00
- [X] T006 RF07, RF21 / CU-05, CU-15 · RN07, RN08 — Ampliar `tests/worker/db-constraints.test.ts` con SQL directo: segunda cita `scheduled` en el mismo bloque falla; mismo estudiante con dos citas con igual `starts_at` falla (**cruce de citas**); segunda `scheduled` futura en la misma especialidad aborta con `RN07_SPECIALTY`; con la primera ya iniciada o `cancelled` se permite; plantillas solapadas del mismo médico o consultorio abortan con `SCHEDULE_CROSS`, y no solapadas (otros días, horas o vigencia) se aceptan; `DELETE` en `cita` y `UPDATE`/`DELETE` en `historial_cambio_cita` fallan; `guardia_operacion` rechaza `ok = 0`
- [X] T007 [P] RF07, RF09, RF10, RF21 / CU-05–CU-07, CU-15 — Ampliar `tests/worker/schemas.test.ts` con los esquemas de agenda y citas: `weekdays` 1–6 sin repetir; horas `^\d{2}:(00|30)$`; motivo de consulta "máximo 300"; motivo de cancelación "5–300"; motivo de cierre y `affectedReason` "5–200"; `acceptRules` solo `true`; `confirmedAppointmentIds` arreglo de texto

### Código compartido

- [X] T008 RF09, RF10 / CU-06, CU-07 · RN02 — Implementar en `src/shared/datetime.ts` `limaToUtc`, `utcToLimaParts`, `addLimaDays`, `limaWeekStart`, `monthRange`, `academicCycleRange` e `isLateChange` con `Intl` y `America/Lima`, sin cambiar las funciones de la feature 001, hasta que pase T004
- [X] T009 RF21 / CU-15 · RN01 — Implementar `src/shared/slots.ts` (función pura: plantillas, cierres, `from`, `to`, `now` → bloques) usando solo `datetime.ts`, hasta que pase T005
- [X] T010 [P] RF07, RF09, RF10, RF12 / CU-05–CU-08 · RN02–RN06 — Crear `src/shared/appointments.ts`: valores guardados en inglés `scheduled`, `attended`, `cancelled`, `no_show`, `reschedule_required` con sus etiquetas en español (Programada, Atendida, Cancelada, Inasistencia, Reprogramación requerida); `CANCELLATION_LIMIT = 2`; texto único del reglamento (24 h; 2 inasistencias → 30 días calendario; tolerancia 10 min; justificación en máximo 48 h; presentarse con carné universitario y DNI; atención gratuita)
- [X] T011 [P] RF07, RF09, RF10, RF21 / CU-05–CU-07, CU-15 — Añadir a `src/shared/errors.ts` los diez códigos y mensajes de [contracts/README.md](./contracts/README.md) y a `ApiErrorBody` los opcionales `appointment` y `affected`; propagarlos en `src/worker/errors.ts` y en `src/react-app/api/client.ts`
- [X] T012 RF07, RF09, RF10, RF21 / CU-05–CU-07, CU-15 — Crear `src/shared/schemas/schedules.ts` y `src/shared/schemas/appointments.ts` (Zod) según los contratos, hasta que pase T007: `weekdays` 1–6 sin repetir; horas `^\d{2}:(00|30)$`; `reason` de consulta "máximo 300"; motivo de cancelación "5–300"; motivo de cierre y `affectedReason` "5–200"; `acceptRules` literal `true`; `confirmedAppointmentIds` arreglo de texto

### Base de datos y datos

- [X] T013 RF07, RF21 / CU-05, CU-15 — Añadir en `src/worker/db/schema.ts` las tablas `consultorio`, `horario_atencion`, `bloque_horario`, `cierre_horario`, `cita`, `historial_cambio_cita`, `contador_cita`, `penalidad` y `guardia_operacion` con las columnas y `CHECK` de [data-model.md](./data-model.md): `horario_atencion.weekdays` "`1..63`", `shift` "`morning` (`end_minute <= 780`) o `afternoon` (`start_minute >= 780`)", minutos "múltiplos de 30, `start < end`"; `bloque_horario.status` "`open` | `closed`", "`ends_at = starts_at + 1800000`"; `cita.code` único, `status` con los cinco valores, `reason` "nulo o ≤ 300", `rules_accepted_at` obligatorio, `dbu_reason` "obligatorio si `reschedule_required`", datos de cancelación "obligatorios si `cancelled`; motivo 5–300"; `penalidad.status` "`active`, `completed`, `revoked`"; `guardia_operacion.ok` "`NOT NULL CHECK (ok = 1)`"
- [X] T014 RF08, RF21 / CU-04, CU-15 — Añadir `weekdays` (0–127), `opens_minute` y `closes_minute` (0–1440) a `especialidad`, `NOT NULL DEFAULT 0`, sin `CHECK` a nivel de tabla en Drizzle (evita recrearla); generar `migrations/0002_*.sql` con `npm run db:generate`, revisar que use `ALTER TABLE ADD COLUMN` y añadir a mano los `CHECK` de columna
- [X] T015 RF07, RF21 / CU-05, CU-15 · RN07, RN08 — Crear con `npx drizzle-kit generate --custom` la migración manual `migrations/0003_*.sql`: índices únicos parciales `cita(bloque_id)` y `cita(estudiante_id, starts_at)` `WHERE status IN ('scheduled','attended','no_show')`; únicos de `bloque_horario` `(medico_id, starts_at)` y `(consultorio_id, starts_at)` `WHERE retired_at IS NULL`; triggers `cita_one_active_per_specialty_{insert,update}`, `horario_atencion_no_overlap_{insert,update}`, `cita_no_delete` y de solo inserción en `historial_cambio_cita`; `INSERT` de la lista fija de consultorios (al menos uno por especialidad con cita); `UPDATE` de días y horas de las especialidades existentes según la tabla de data-model; hasta que pase T006
- [X] T016 [P] RF08, RF21 / CU-04, CU-15 — Añadir días y horas de especialidad a `seed/seed-data.ts` y a `scripts/generate-seed.ts`, regenerar `seed/seed.sql` y actualizar `seedCatalogs` en `tests/worker/helpers.ts`; mantener en verde `tests/worker/seed.test.ts`
- [X] T017 [P] RF07, RF21 / CU-05, CU-15 — Añadir en un archivo nuevo `tests/worker/schedule-helpers.ts` utilidades para crear consultorio, plantilla, bloques (en instantes relativos a un `now` dado), cita y penalidad
- [X] T018 RF21 / CU-15 · RN03, RN07, RN08 — Crear `scripts/generate-schedule-seed.ts`, que usa `src/shared/slots.ts` y escribe `seed/seed-schedule.sql` con fechas relativas a hoy: plantillas de los 4 médicos según sus especialidades, bloques pasados y de 4 semanas, citas en los cinco estados sin violar RN07/RN08, un cierre y una penalidad activa para `estudiante10.demo@unsch.edu.pe`; hacer que `db:seed:local` en `package.json` lo genere y ejecute

### Infraestructura de la API

- [X] T019 RF21 / CU-15 — Añadir a `src/worker/services/audit.ts` los tipos `SCHEDULE_CREATED`, `SCHEDULE_UPDATED`, `SCHEDULE_DEACTIVATED`, `CLOSURE_CREATED`, `CLOSURE_REOPENED` con etiquetas en español

**Checkpoint**: base lista; `npm run db:reset:local` deja datos de demostración.

---

## Fase 3: US1 — Definir la agenda de cada médico (P1) 🎯 MVP

**Objetivo**: el administrador crea plantillas y el sistema publica 4 semanas de bloques.
**Prueba independiente**: quickstart, escenarios 1 y 2 y sección "Cron".

### Pruebas primero

- [X] T020 [P] [US1] RF21 / CU-15 · RN01 — `tests/worker/schedules.test.ts` según [schedules.openapi.yaml](./contracts/schedules.openapi.yaml): crear genera los bloques y devuelve `generatedBlocks`; cruce por médico y por consultorio → 409 `SCHEDULE_OVERLAP` que identifica día, rango y vigencia, y dos altas solapadas en paralelo dejan una sola; rechazo por rango inválido, fuera de días u horario de la especialidad, especialidad sin cita, médico no activo y vigencia pasada o mayor a 6 meses, con error por campo; modificar y dar de baja solo afectan bloques futuros; versión antigua → 409 `SCHEDULE_CHANGED`; si hay citas futuras en los bloques que se quitarían → 409 `APPOINTMENTS_AFFECTED` sin cambios; `GET /admin/agenda` devuelve nombre, código de estudiante y de cita del ocupante y **nunca el motivo de consulta** (comprobar que el texto del motivo no aparece en ninguna parte de la respuesta, tampoco en la de `APPOINTMENTS_AFFECTED`) (FR-037); `GET /admin/schedules` y `GET /admin/schedule-catalogs` devuelven lo esperado; un médico suspendido o inactivo con plantillas vigentes figura en los catálogos con `active: false`, no admite crear ni modificar, sí dar de baja, y tras la baja otro médico puede usar su consultorio y horario
- [X] T021 [P] [US1] RF21 / CU-15 — `tests/worker/scheduled.test.ts`: el proceso programado con un `now` dado extiende la ventana un día, es idempotente, recupera varios días perdidos, aplica cierres vigentes e ignora plantillas dadas de baja o vencidas
- [X] T022 [US1] RF21 / CU-15; RF03 / CU-03 — Ampliar `tests/worker/authorization-matrix.test.ts` con las rutas `/admin/schedule-catalogs`, `/admin/schedules*` y `/admin/agenda` (sin sesión 401; estudiante y médico 403)
- [X] T023 [P] [US1] RF21 / CU-15 — `tests/ui/SchedulesSection.test.tsx`: formulario con labels, errores en el campo, mensaje de cruce y cantidad de bloques creados

### Implementación

- [X] T024 [US1] RF21 / CU-15 · RN01 — `src/worker/services/schedules.ts`: validaciones de FR-002 a FR-005, crear, modificar (los bloques que siguen en la plantilla se actualizan en su sitio, los que salen reciben `retired_at`), dar de baja y consultar (los médicos no activos solo admiten consulta y baja, FR-006); insertar bloques en una sola sentencia `INSERT … SELECT … FROM json_each(?1) WHERE true ON CONFLICT DO NOTHING` (research R2); traducir `SCHEDULE_CROSS` a `SCHEDULE_OVERLAP`; registrar auditoría en el mismo `batch`
- [X] T025 [US1] RF21 / CU-15 — `src/worker/routes/admin-schedules.ts` (catálogos, plantillas y agenda semanal con estado derivado y ocupante: nombre, código de estudiante y de cita, **sin** motivo de consulta) y montarlo en `src/worker/app.ts`
- [X] T026 [US1] RF21 / CU-15 — `src/worker/scheduled.ts` (extiende la ventana por lotes de plantillas y actualiza `generated_until_at`) y en `src/worker/index.ts` `export default Object.assign(app, { scheduled })`, para que las pruebas sigan usando `app.request`
- [X] T027 [P] [US1] RF21 / CU-15 — `src/react-app/api/schedules.ts` (consultas y mutaciones de TanStack Query)
- [X] T028 [US1] RF21 / CU-15 — `src/react-app/pages/admin/SchedulesSection.tsx` y `ScheduleFormDialog.tsx`: sección "Gestión de Horarios de Atención" con selector de médico (los no activos marcados "No activo", solo con consulta y baja), lista de plantillas, formulario (días, turno, horas, consultorio de lista, vigencia) y agenda semanal; añadirla con enlace directo propio e índice en `src/react-app/pages/AdminPanelPage.tsx`

**Checkpoint**: la agenda se define y se publica sola.

---

## Fase 4: US2 — Consultar horarios disponibles (P1)

**Objetivo**: ver cupos del mes, de la semana y bloques por turno.
**Prueba independiente**: quickstart, escenario 3.

### Pruebas primero

- [X] T029 [P] [US2] RF08 / CU-04 · RN01, RN08 — `tests/worker/availability.test.ts` según [availability.openapi.yaml](./contracts/availability.openapi.yaml): tarjetas del mes; 6 días con `open`, `full` ("Agotado") o `none`; estados `available`/`occupied`/`unavailable` (iniciado, cerrado, retirado, médico no activo); `lateNotice` en bloques a menos de 24 h; la respuesta no contiene ningún dato de quien ocupa; el Tópico aparece sin médicos; médico inexistente 404
- [X] T030 [US2] RF08 / CU-04; RF03 / CU-03 — Ampliar `tests/worker/authorization-matrix.test.ts`: `/specialties` y `/availability` permiten estudiante y administrador, niegan médico (403) y sin sesión (401)
- [X] T031 [P] [US2] RF08 / CU-04 — `tests/ui/BookingAvailability.test.tsx`: leyenda con los cuatro estados distinguibles por texto o ícono, "No hay horarios disponibles", "Agotado", navegación de semanas con teclado y bloques no seleccionables

### Implementación

- [X] T032 [US2] RF08 / CU-04 — `src/worker/services/availability.ts` (especialidades con médicos, semana y resumen del mes; estado derivado, sin columna "ocupado") y `src/worker/routes/availability.ts`, montado en `src/worker/app.ts`
- [X] T033 [P] [US2] RF08 / CU-04 — Componentes `src/react-app/components/WeekCalendar.tsx`, `SlotGrid.tsx` (turnos mañana y tarde, `aria-pressed` en el seleccionado) y `DoctorCard.tsx` (iniciales, sin fotos; colegiatura, turnos, lugar y modalidad presencial)
- [X] T034 [US2] RF08 / CU-04 — `src/react-app/api/availability.ts` y `src/react-app/pages/BookingPage.tsx` en `/horarios`: selectores de especialidad y médico, tarjetas Disponibles/Ocupados, calendario, cuadrícula y aviso de urgencias 24 h sin cita (sin anexo telefónico)
- [X] T035 [US2] RF08 / CU-04 — Registrar `/horarios` en `src/react-app/router.tsx` (rol student), marcar "Horarios Disponibles" como disponible en `src/shared/roles.ts` y actualizar `tests/ui/Sidebar.test.tsx`

**Checkpoint**: la disponibilidad real es visible.

---

## Fase 5: US3 — Agendar una cita en tres pasos (P1)

**Objetivo**: reservar con código y ticket, sin dobles reservas ni cruces.
**Prueba independiente**: quickstart, escenarios 4, 5, 6 y 11.

### Pruebas primero

- [X] T036 [P] [US3] RF07 / CU-05 · RN08 — `tests/worker/booking-concurrency.test.ts` (**doble reserva simultánea**): 50 estudiantes reservan en paralelo el mismo bloque → exactamente un 201, 49 respuestas 409 `SLOT_TAKEN` con "El horario seleccionado acaba de ser reservado. Elige otro." y una sola fila en `cita` y en el historial; el mismo estudiante repite su reserva (doble clic y reintento) → 200 con la misma cita y sin duplicado
- [X] T037 [P] [US3] RF07 / CU-05 · RN07 — `tests/worker/booking-overlap.test.ts` (**cruce de citas**): misma fecha y hora en otra especialidad → 409 `APPOINTMENT_OVERLAP` con la cita que lo impide; segunda activa en la especialidad → 409 `SPECIALTY_LIMIT`; también con la primera en `reschedule_required`; permitido si la primera está cancelada o ya empezó; dos reservas simultáneas del mismo estudiante que incumplen RN07 dejan una sola
- [X] T038 [P] [US3] RF15, RF07 / CU-05 · RN03, RN04 — `tests/worker/booking-penalty.test.ts` (**estudiante suspendido**): con penalidad vigente → 403 `PENALTY_ACTIVE` con motivo y fecha de fin, sin filas nuevas; puede consultar disponibilidad, que incluye `penalty`; penalidad revocada, cumplida, vencida (`ends_at = now`) o futura no bloquea; penalidad creada entre la consulta y la confirmación bloquea; casos directos de `getActivePenalty(db, studentId, now)` en los límites (`starts_at = now` activa, `ends_at = now` no)
- [X] T039 [P] [US3] RF07 / CU-05 · RN02, RN08 — `tests/worker/booking.test.ts` según [appointments.openapi.yaml](./contracts/appointments.openapi.yaml): 201 con código `C-AAAA-NNNNN` correlativo y único; historial `booked`; sin `acceptRules` o motivo de más de 300 → 400; bloque cerrado, retirado, iniciado o de médico no activo → 409 `SLOT_UNAVAILABLE`; se permite a menos de 24 h
- [X] T040 [US3] RF07 / CU-05; RF03 / CU-03 — Ampliar `tests/worker/authorization-matrix.test.ts`: `POST /me/appointments` solo estudiante; sin `Origin` válido, 403
- [X] T041 [P] [US3] RF07 / CU-05 · RN02 — `tests/ui/BookingPage.test.tsx`: stepper de 3 pasos; confirmar exige la aceptación; retroceder conserva todo; cambiar especialidad descarta médico, fecha y bloque y conserva el motivo; "Limpiar Selección"; aviso de menos de 24 h; tras `SLOT_TAKEN` conserva especialidad, médico, fecha y motivo y refresca la cuadrícula; estudiante suspendido ve motivo y fecha y no puede confirmar; error de red permite reintentar

### Implementación

- [X] T042 [US3] RF15 / CU-05 · RN03 — Crear `src/worker/services/penalties.ts`: `getActivePenalty(db, studentId, now)` → activa si `status = 'active' AND starts_at <= now < ends_at` (solo lectura), hasta que pasen sus casos de `booking-penalty.test.ts`
- [X] T043 [US3] RF07 / CU-05 · RN03, RN07, RN08 — `bookAppointment` en `src/worker/services/appointments.ts` en un único `batch`: contador anual, `INSERT … SELECT … WHERE` (bloque abierto, no retirado, futuro, médico activo, especialidad con cita, sin penalidad) e historial; **ante cualquier error o cero filas, comprobar primero si el estudiante ya tiene ese bloque (200)**, porque el trigger de especialidad salta antes que el índice; después traducir a `SLOT_TAKEN`, `APPOINTMENT_OVERLAP`, `SPECIALTY_LIMIT`, `PENALTY_ACTIVE` o `SLOT_UNAVAILABLE` (research R4); hasta que pasen T036–T039
- [X] T044 [US3] RF07 / CU-05 — `getMyAppointment` en el mismo servicio (con `actions` calculadas en el servidor e historial; cita ajena 404) y `src/worker/routes/me-appointments.ts` (`POST` y `GET /{id}`), montado en `src/worker/app.ts`; incluir `penalty` en la respuesta de `src/worker/routes/availability.ts`
- [X] T045 [P] [US3] RF07 / CU-05 — `src/react-app/components/Stepper.tsx` y `src/react-app/pages/booking/SummaryPanel.tsx` (datos del estudiante desde `/me/profile`, motivo opcional con contador, checkbox con el reglamento de `src/shared/appointments.ts`, "Confirmar Cita Médica", "Limpiar Selección")
- [X] T046 [US3] RF07 / CU-05 · RN02, RN03 — Completar `src/react-app/pages/BookingPage.tsx` y `src/react-app/api/appointments.ts`: asistente, aviso de penalidad, aviso de 24 h, manejo de errores 403/409 y paso 3 de éxito con código, sin afirmar que se envió correo
- [X] T047 [US3] RF07 / CU-05 · RN06, RN11 — `src/react-app/pages/TicketPage.tsx` en `/horarios/ticket/:id` con `window.print()` y estilos de impresión en `src/react-app/styles/base.css` (solo el ticket): código, estudiante, especialidad, médico, fecha, hora, consultorio, tolerancia, carné y DNI, atención gratuita; botones "Imprimir" y "Descargar ticket"; registrar la ruta en `src/react-app/router.tsx`

**Checkpoint**: MVP completo (US1–US3): agenda, disponibilidad y reserva.

---

## Fase 6: US4 — Mis Citas Médicas (P2)

**Objetivo**: historial con indicadores, pestañas, búsqueda y reglamento.
**Prueba independiente**: entrar con un estudiante de demostración con varios estados.

### Pruebas primero

- [X] T048 [P] [US4] RF12 / CU-08 — `tests/worker/appointments-list.test.ts`: indicadores (año calendario de Lima), conteos con `reschedule_required` dentro de "Programadas", inasistencias solo en "Todas", búsqueda por médico o especialidad sin tildes ni mayúsculas, orden (reprogramación requerida, próximas, resto), páginas de 10, `pendingRecord`, solo citas propias, y 404 en la ajena
- [X] T049 [P] [US4] RF12 / CU-08 · RN02, RN03, RN06, RN09 — `tests/ui/AppointmentsPage.test.tsx`: cuatro indicadores, pestañas con conteo y teclado, buscador, tarjeta con todos sus datos, canceladas con fecha y motivo, estados vacíos, panel "Reglamento de Bienestar" y aviso de urgencias

### Implementación

- [X] T050 [US4] RF12 / CU-08 — `listMyAppointments` en `src/worker/services/appointments.ts` (filtrado y paginación en el Worker, research R11) y `GET /me/appointments` en `src/worker/routes/me-appointments.ts`; añadir las rutas `GET` a la matriz en `tests/worker/authorization-matrix.test.ts`
- [X] T051 [P] [US4] RF12 / CU-08 — `src/react-app/components/KpiCard.tsx`, `AppointmentCard.tsx` (chips: Programada guinda, Atendida verde, Cancelada rojo claro, Inasistencia ámbar, Reprogramación requerida destacada con el motivo de la DBU; etiqueta gris "Reprogramada") y `RegulationPanel.tsx`
- [X] T052 [US4] RF12 / CU-08 — `src/react-app/pages/AppointmentsPage.tsx` (`/citas`) y `AppointmentDetailPage.tsx` (`/citas/:id`, con historial de cambios y acceso al ticket); rutas en `src/react-app/router.tsx`, "Mis Citas" disponible en `src/shared/roles.ts` y `tests/ui/Sidebar.test.tsx` actualizado

**Checkpoint**: el estudiante ve todas sus citas.

---

## Fase 7: US5 — Cancelar una cita (P2)

**Objetivo**: cancelar con motivo, advertir si es tardía y liberar el bloque.
**Prueba independiente**: quickstart, escenario 7.

### Pruebas primero

- [X] T053 [P] [US5] RF09 / CU-06 · RN02, RN05, RN08 — `tests/worker/cancel.test.ts`: **anticipación de 24 h en America/Lima** (exactamente 24 h no es tardía; 1 ms menos sí; casos que cruzan la medianoche UTC); tardía sin `acknowledgeLate` → 400; motivo fuera de 5–300 → 400; atendida, cancelada, inasistencia o iniciada → 409 `APPOINTMENT_NOT_MODIFIABLE`; versión antigua → 409 `APPOINTMENT_CHANGED`; ajena 404; bloque vuelve a `available` salvo cerrado; `cancellationsThisCycle` cuenta por ciclo y nunca bloquea; desde `reschedule_required` no es tardía ni cuenta; estudiante suspendido sí puede cancelar
- [X] T054 [P] [US5] RF09 / CU-06 · RN02, RN05 — `tests/ui/CancelDialog.test.tsx`: motivo obligatorio, advertencia de tardía, aviso al tener 2 o más sin impedir confirmar, cerrar no cambia nada, error de red conserva el texto

### Implementación

- [X] T055 [US5] RF09 / CU-06 · RN02, RN05 — `cancelAppointment` en `src/worker/services/appointments.ts` (actualización condicionada por versión y estado e historial en un `batch`) y `POST /me/appointments/{id}/cancel` en `src/worker/routes/me-appointments.ts`; añadir la ruta a `tests/worker/authorization-matrix.test.ts`
- [X] T056 [US5] RF09 / CU-06 · RN02, RN05 — `src/react-app/pages/appointments/CancelDialog.tsx` sobre `Dialog.tsx`, con la mutación en `src/react-app/api/appointments.ts`, abierto desde la tarjeta y el detalle

**Checkpoint**: los cupos cancelados se reutilizan.

---

## Fase 8: US6 — Reprogramar una cita (P2)

**Objetivo**: mover la cita sin riesgo de perderla.
**Prueba independiente**: quickstart, escenario 8.

### Pruebas primero

- [X] T057 [P] [US6] RF10 / CU-07 · RN02, RN07, RN08 — `tests/worker/reschedule.test.ts`: conserva código, `rescheduled = 1`, historial con horario anterior y nuevo; el bloque anterior se libera; **doble reserva simultánea** (dos reprogramaciones, o reprogramación y reserva, al mismo bloque: gana una y la otra conserva su cita intacta); **cruce de citas** al moverse sobre otra cita propia; otra especialidad → 409; otro médico de la misma se permite; **anticipación de 24 h** respecto del horario actual, con límite exacto; **estudiante suspendido** → 403 `PENALTY_ACTIVE` sin cambios; desde `reschedule_required` vuelve a `scheduled` sin marca de tardía
- [X] T058 [P] [US6] RF10 / CU-07 — `tests/ui/RescheduleDialog.test.tsx`: no confirma sin bloque, advertencia de tardía, aviso de bloque ya tomado y bloqueo visible para el suspendido con motivo y fecha

### Implementación

- [X] T059 [US6] RF10 / CU-07 · RN02, RN03, RN07, RN08 — `rescheduleAppointment` en `src/worker/services/appointments.ts`: `UPDATE` condicionado (versión, estado, bloque válido, sin penalidad, misma especialidad) e historial en un `batch`, con la misma traducción de errores de T043; ruta en `src/worker/routes/me-appointments.ts` y en `tests/worker/authorization-matrix.test.ts`; aceptar `appointmentId` en `src/worker/services/availability.ts`
- [X] T060 [US6] RF10 / CU-07 — `src/react-app/pages/appointments/RescheduleDialog.tsx` reutilizando `WeekCalendar` y `SlotGrid`, con selector de médico de la especialidad; abierto desde la tarjeta y el detalle

**Checkpoint**: ciclo completo de la cita.

---

## Fase 9: US7 — Cierres y citas afectadas por la DBU (P2)

**Objetivo**: cerrar bloques y feriados, reabrir, y pasar las citas afectadas a "Reprogramación
requerida" con confirmación.
**Prueba independiente**: quickstart, escenarios 9, 10 y 12.

### Pruebas primero

- [X] T061 [P] [US7] RF21 / CU-15 · RN08 — `tests/worker/closures.test.ts`: cerrar bloque, rango, día de un médico y feriado para todos; los generados después nacen cerrados; reabrir cierre o bloque solo si no empezó; motivo obligatorio; auditoría; `GET /admin/closures` lista los cierres vigentes y futuros con su `id`; ni esa lista ni el 409 de citas afectadas contienen el motivo de consulta (FR-037)
- [X] T062 [P] [US7] RF21, RF10 / CU-15, CU-07 · RN05, RN07 — `tests/worker/affected.test.ts`: sin confirmar → 409 `APPOINTMENTS_AFFECTED` con la lista y nada cambia; confirmando, todo se aplica junto; una reserva nueva no confirmada aborta todo y devuelve la lista actualizada; aplica a cierre, cambio y baja de plantilla, suspensión, desactivación y cambio de especialidad (que además da de baja plantillas y retira bloques); conflicto de versión del usuario no marca ninguna cita; reactivar no restaura; la cita queda con `dbu_reason`, libera el bloque y cuenta como activa de la especialidad
- [X] T063 [US7] RF21 / CU-15; RF03 / CU-03 — Ampliar `tests/worker/authorization-matrix.test.ts` con `/admin/closures*` y `/admin/blocks/{id}/reopen`
- [X] T064 [P] [US7] RF21 / CU-15 — `tests/ui/AffectedAppointmentsDialog.test.tsx`: lista nombre, código y hora (sin motivo de consulta), exige motivo, cancelar no envía nada

### Implementación

- [X] T065 [US7] RF21 / CU-15 — `src/worker/services/affected.ts`: buscar afectadas y construir las sentencias del `batch`: guarda en `guardia_operacion` (citas no confirmadas o versión cambiada), cambio a `reschedule_required`, historial y vaciado de la guarda (research R6)
- [X] T066 [US7] RF21 / CU-15 · RN08 — `src/worker/services/closures.ts` y las rutas de cierres y reapertura en `src/worker/routes/admin-schedules.ts`, usando `affected.ts`; hasta que pase T061
- [X] T067 [US7] RF21 / CU-15 — Usar `affected.ts` en la modificación y baja de `src/worker/services/schedules.ts` (reemplaza el rechazo sin confirmación de T024)
- [X] T068 [US7] RF21 / CU-15; RF01, RF03 / CU-03 — Integrar en `changeUserStatus` y `updateUser` de `src/worker/services/users.ts` la confirmación y la guarda de versión; añadir `confirmedAppointmentIds` en `src/shared/schemas/users.ts` y `src/worker/routes/admin-users.ts`; las pruebas existentes `admin-users-*.test.ts` siguen en verde
- [X] T069 [US7] RF21 / CU-15 — `src/react-app/pages/admin/AffectedAppointmentsDialog.tsx` y usarlo desde `SchedulesSection.tsx`, `StatusChangeDialog.tsx` y `UserFormDialog.tsx`; añadir en `SchedulesSection.tsx` el cierre y la reapertura
- [X] T070 [US7] RF10, RF09 / CU-07, CU-06 — Verificar y completar en `AppointmentCard.tsx`, `CancelDialog.tsx` y `RescheduleDialog.tsx` el caso "Reprogramación requerida" (sin ticket, sin aviso de tardía), con su prueba en `tests/ui/AppointmentsPage.test.tsx`

**Checkpoint**: la disponibilidad publicada sigue siendo real ante imprevistos.

---

## Fase 10: US8 — Inicio del estudiante (P3)

**Objetivo**: resumen, cita vigente, accesos y normativa.
**Prueba independiente**: entrar con un estudiante con cita y otro sin citas.

### Pruebas primero

- [X] T071 [P] [US8] RF08, RF12 / CU-04, CU-08 · RN03, RN05 — `tests/worker/dashboard.test.ts`: indicadores del ciclo en hora de Lima, límite 2, cita vigente más próxima, lista de reprogramación requerida, **estudiante suspendido** con motivo y fecha de fin; solo estudiante (añadir a `authorization-matrix.test.ts`)
- [X] T072 [P] [US8] RF08, RF12 / CU-04, CU-08 — `tests/ui/StudentHome.test.tsx`: bienvenida, indicadores, cita vigente y estado vacío, acciones rápidas con "Próximamente", especialidades y Tópico 24 h, normativa, avisos de suspensión y de reprogramación

### Implementación

- [X] T073 [US8] RF12 / CU-08 — `getDashboard` en `src/worker/services/appointments.ts` y `GET /me/dashboard` en `src/worker/routes/me-appointments.ts`
- [X] T074 [US8] RF08, RF12 / CU-04, CU-08 — `src/react-app/pages/StudentHome.tsx` (tarjeta del estudiante con iniciales, sin QR ni avisos) y mostrarlo desde `src/react-app/pages/HomePage.tsx` para el rol student, sin cambiar el inicio de médico y administrador

**Checkpoint**: las ocho historias funcionan.

---

## Fase 11: Cierre y calidad (Polish)

- [X] T075 [P] RF08, RF12 / CU-04, CU-08 · RNF02 — `tests/worker/performance-availability.test.ts`: con 20 médicos y 4 semanas publicadas, disponibilidad semanal y lista de citas responden dentro del margen de SC-010
- [X] T076 [P] RF07–RF10, RF21 / CU-04–CU-07, CU-15 · RNF06 — Revisar accesibilidad (SC-012): reservar, cancelar y reprogramar solo con teclado, foco visible, labels y contraste de los estados de bloque y chips; corregir en `src/react-app/`
- [X] T077 [P] RF21 / CU-15 — Actualizar `README` o `docs/` con el cron, los datos de demostración y `db:reset:local`
- [X] T078 RF07–RF10, RF12, RF21 / CU-04–CU-08, CU-15 — Ejecutar los 13 escenarios y la sección "Cron" de [quickstart.md](./quickstart.md) y `npm run check`; registrar el resultado
- [X] T079 RF07, RF08 / CU-04, CU-05 · RNF01 — **Verificación visual** de `/horarios` contra `docs/contexto/ui/01-horarios-reserva.png` a 1440 px y 375 px (stepper, criterios, tarjeta del médico, calendario, cuadrícula y leyenda, resumen, éxito); anotar diferencias en `specs/002-schedules-appointments/visual-review.md` y corregir las no deliberadas
- [X] T080 RF09, RF10, RF12 / CU-06–CU-08 — **Verificación visual** de `/citas` contra `docs/contexto/ui/02-mis-citas.png` a 1440 px y 375 px (indicadores, pestañas, buscador, tarjetas, reglamento, urgencias); anotar en `visual-review.md` y corregir
- [X] T081 RF08, RF12 / CU-04, CU-08 — **Verificación visual** del inicio del estudiante contra `docs/contexto/ui/03-dashboard-estudiante.png` a 1440 px y 375 px (bienvenida, indicadores, cita vigente, acciones, especialidades, normativa); anotar en `visual-review.md` y corregir. Las diferencias de "Supuestos" de la spec son deliberadas

---

## Dependencias y orden

```text
Setup → Base → US1 → US2 → US3 → US4 → US5 → US6 → US7 → US8 → Cierre
                                    └────────────► US8 (solo necesita US4)
```

- **US1**: solo la base. **US2**: se puede desarrollar con los datos de `schedule-helpers`, pero se
  demuestra con US1. **US3**: necesita US2.
- **US4**: necesita US3. **US5** y **US6**: necesitan US4; entre sí son independientes salvo que
  comparten `services/appointments.ts`.
- **US7**: los cierres solo necesitan US1; las citas afectadas necesitan US3, y T070 necesita US5 y
  US6.
- **US8**: necesita US4.

## Ejecución en paralelo

| Fase | Tareas que pueden ir a la vez |
|---|---|
| Base | T004, T005, T007 · T010, T011 · T016, T017 (tras la base de datos) |
| US1 | T020, T021, T023 |
| US2 | T029, T031 · T033 mientras se hace T032 |
| US3 | T036, T037, T038, T039, T041 · T045 mientras se hace T043 |
| US4 | T048, T049 · T051 mientras se hace T050 |
| US5 | T053, T054 |
| US6 | T057, T058 |
| US7 | T061, T062, T064 |
| US8 | T071, T072 |
| Cierre | T075, T076, T077 |

Las tareas sobre `authorization-matrix.test.ts`, `services/appointments.ts`, `app.ts`,
`router.tsx` y `schema.ts` no se paralelizan entre sí.

## Estrategia de implementación

1. **MVP**: Setup, base y US1–US3. Validar con los escenarios 1–6 y 11 antes de seguir.
2. **Entrega incremental**: US4 → US5 → US6 → US7 → US8, cerrando cada fase con `npm run check`.
3. Commits Conventional Commits por tarea o grupo lógico; PR a `main` al terminar la Fase 11.

## Pruebas específicas pedidas

| Prueba | Tareas |
|---|---|
| Doble reserva simultánea | T006, T036, T057 |
| Cruce de citas | T006, T037, T057 |
| Anticipación de 24 h en America/Lima | T004, T053, T057 |
| Estudiante suspendido | T038, T053, T057, T071 |
