---
description: "Lista de tareas de la feature 003: atención médica, historial clínico y recetas digitales"
---

# Tareas: Atención médica, historial clínico y recetas digitales

**Entrada**: documentos de diseño en `specs/003-clinical-records-prescriptions/`

**Prerrequisitos**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/README.md), [quickstart.md](./quickstart.md)

**Pruebas**: TDD obligatorio. En cada fase las tareas de pruebas van primero y deben **fallar** antes
de implementar.

**Organización**: por historia de usuario. Cada descripción empieza con el RF/CU (y RN) que la
justifica; `FR-xxx` remite a la [spec](./spec.md).

## Formato: `[ID] [P?] [Historia] RF/CU/RN — Descripción`

- **[P]**: se puede hacer en paralelo (archivos distintos, sin dependencias pendientes).
- **[US1]…[US6]**: historia de usuario de la spec.
- Al cerrar cada fase: `npm run check` sin errores.
- Reglas para todas las tareas: sin dependencias nuevas; interfaz y mensajes en español (Perú), código
  en inglés; colores solo con tokens; cada ruta con `requireSession` y control de rol y de recurso;
  toda escritura de varias tablas en un único `batch` (`runStatements`); las reglas de tiempo se
  evalúan en el servidor y los servicios reciben `now`; ningún dato clínico en mensajes de error,
  `console`, `localStorage` ni IndexedDB; datos de prueba ficticios.

---

## Fase 1: Preparación (Setup)

- [X] T001 RF16 / CU-12 — Ejecutar `npm install && npm run check` en la rama `003-clinical-records-prescriptions` antes de cambiar nada y anotar cualquier fallo previo
- [X] T002 [P] RF16 / CU-12 — Añadir `seed/seed-clinical.sql` a `.gitignore` y `.prettierignore`

---

## Fase 2: Base común (Foundational)

**⚠️ CRÍTICO**: ninguna historia empieza antes de cerrar esta fase.

### Pruebas primero

- [X] T003 [P] RF11, RF14, RF17, RF23 / CU-09, CU-12, CU-17 · RN06 — `tests/worker/clinical-dates.test.ts` (FR-036): el plazo de 3 días termina a las 00:00 de Lima del cuarto día (23:59 del tercero vale, 00:00 ya no), también con instantes entre 00:00 y 05:00 UTC; inasistencia permitida desde `startsAt + 600000` exactos y no 1 ms antes; "registro tardío" = fecha de Lima del registro posterior a la de la cita; mismo día de Lima; IMC con un decimal; 24 h del descanso
- [X] T004 [P] RF16–RF18, RF20, RF23 / CU-12, CU-14, CU-17 — `tests/worker/clinical-constraints.test.ts` con SQL directo según [data-model.md](./data-model.md): `UPDATE` y `DELETE` fallan en `consulta`, `signos_vitales`, `diagnostico`, `tratamiento`, `detalle_receta`, `descanso_medico`, `adenda` y `auditoria_clinica`; `receta` no se borra y solo pasa una vez a anulada; segunda consulta de una cita falla; segunda receta `primary` y tercera complementaria vigente fallan (una anulada no cuenta); posición 11 y medicamento repetido en una receta fallan; secundario igual al principal falla; rangos de signos vitales y presión con un solo valor o sistólica ≤ diastólica fallan; `ends_at` del descanso distinto de 24 h falla; insertar un `estudiante` crea `historial_clinico` `HC-AAAA-NNNN` y `antecedente` con año de Lima (probar `usuario.created_at` a las 02:00 UTC del 1 de enero); tras borrar historiales y contador y volver a ejecutar las sentencias de carga de la migración (importada como texto), `contador_clinico` queda en el último número de cada año y el alta siguiente no choca; pasar una cita a `cancelled` o `reschedule_required` borra su borrador; hay unos 60 códigos en `codigo_cie10` (FR-018, FR-019, FR-024, FR-034, FR-037)
- [X] T005 [P] RF07, RF11, RF14 / CU-05, CU-09 · RN07 — Ampliar `tests/worker/db-constraints.test.ts` (research R6): con una cita ya iniciada y otra futura de la misma especialidad, actualizar la antigua a `scheduled` (llegada o deshacer inasistencia) no aborta; con una `reschedule_required` y otra futura `scheduled` de la especialidad, marcar llegada anticipada o cambiar el consultorio de la futura tampoco; insertar, reprogramar o reactivar una cita futura que choque sigue abortando con `RN07_SPECIALTY`
- [X] T006 [P] RF16, RF18, RF23 / CU-12, CU-14, CU-17 — Ampliar `tests/worker/schemas.test.ts` con `src/shared/schemas/clinical.ts`: signos vitales "sistólica 60–250 y diastólica 30–150", "frecuencia cardiaca 30–220", "respiratoria 5–60", "temperatura 34–43" y "peso 20–300" con un decimal, "saturación 50–100", "talla 100–230", ambas presiones o ninguna y sistólica mayor; `symptoms` y `observations` obligatorios "hasta 2000"; `physicalExam` opcional "hasta 2000"; principal obligatorio, secundario distinto y tipo sin valor por defecto; `instructions` "hasta 2000", obligatorias si hay ítems; duración "1 a 365 días enteros"; máximo 10 ítems sin repetir, `dose`, `frequency`, `duration` "1–100", `quantity` "entera de 1 a 999"; alergias "hasta 500", notas "hasta 200"; adenda "5 a 1000"; anulación "5 a 200"; mensaje general en el orden: "Faltan completar síntomas u observaciones", "Selecciona el diagnóstico principal (CIE-10)", "Faltan las indicaciones del tratamiento" (FR-009 a FR-015, FR-020, FR-025); el esquema de borrador solo limita tamaños: acepta temperatura 3, un ítem de receta sin dosis ni cantidad y un diagnóstico sin tipo
- [X] T007 [P] RF16 / CU-12 · RNF05 — `tests/worker/error-logging.test.ts` (research R5, FR-035): al forzar un fallo de consulta con un texto marcador como parámetro, ni la respuesta ni lo escrito con `console.error` contienen el marcador, la sentencia SQL ni `params:`; sí queda el nombre del error y el mensaje del motor
- [X] T008 RF19 / CU-13 · RNF04, RNF05 — `tests/worker/clinical-access.test.ts` (FR-028, FR-029): "es paciente de" verdadero con consulta propia (aunque cambie la especialidad), cita de hoy `scheduled` o `attended`, `scheduled` con llegada, o `scheduled` de los últimos 3 días; falso con citas futuras, canceladas, `reschedule_required`, con cualquier inasistencia (también la de hoy) o de otro médico; la denegación deja una fila `denied` en `auditoria_clinica` con actor, estudiante (nulo si no se conoce) y tipo de recurso

### Código compartido

- [X] T009 RF11, RF17, RF23 / CU-09, CU-12, CU-17 · RN06 — Crear `src/shared/clinical.ts` sobre `src/shared/datetime.ts`: plazos de T003, constantes de rangos y límites, IMC, etiquetas en español de tipo de diagnóstico, antecedentes y clase de receta, y tipos de las respuestas de [contracts/](./contracts/README.md)
- [X] T010 [P] RF16, RF18, RF23 / CU-12, CU-14, CU-17 — Crear `src/shared/schemas/clinical.ts` (Zod): `consultationDraftSchema`, `consultationSchema`, `antecedentSchema`, `addendumSchema`, `complementaryPrescriptionSchema`, `annulmentSchema`, hasta que pase T006
- [X] T011 [P] RF11, RF16, RF23 / CU-09, CU-12, CU-17 — Añadir a `src/shared/errors.ts` los 14 códigos y mensajes de [contracts/README.md](./contracts/README.md); `NO_SHOW_TOO_EARLY` y `MEDICATION_EXPIRED` llevan la hora y el nombre

### Base de datos

- [X] T012 RF11, RF16–RF20, RF23 / CU-09, CU-12–CU-14, CU-17 — Añadir en `src/worker/db/schema.ts` las columnas `cita.arrived_at`, `cita.arrival_late` (0/1, por defecto 0) y `cita.no_show_at`, y las tablas `historial_clinico`, `antecedente`, `consulta`, `signos_vitales`, `codigo_cie10`, `diagnostico`, `tratamiento`, `medicamento`, `receta`, `detalle_receta`, `descanso_medico`, `adenda`, `borrador_consulta`, `contador_clinico` y `auditoria_clinica` con **todas** las columnas, tipos, `CHECK`, claves e índices de [data-model.md](./data-model.md); generar `migrations/0004_*.sql` con `npm run db:generate` y revisar que `cita` solo reciba `ALTER TABLE ADD COLUMN` (sin recrearla)
- [X] T013 RF18, RF20, RF23 / CU-14, CU-17 · RN07 — Crear con `npx drizzle-kit generate --custom` la migración manual `migrations/0005_*.sql`: índice único parcial `receta(consulta_id) WHERE kind = 'primary'`; triggers de solo inserción de T004; trigger de anulación única de `receta` y de máximo 2 complementarias vigentes; trigger `AFTER INSERT ON estudiante` que incrementa `contador_clinico` (`HC`, año de `usuario.created_at` en UTC−5) y crea `historial_clinico` y `antecedente`; carga de los historiales de estudiantes existentes en orden de alta y, a continuación, `contador_clinico` en el último número de cada año; trigger que borra `borrador_consulta` al pasar la cita a `cancelled` o `reschedule_required`; reemplazar `cita_one_active_per_specialty_update` por uno `BEFORE UPDATE OF status, starts_at, especialidad_id` que exija además `NEW.starts_at > NEW.updated_at`; `INSERT` de unos 60 códigos CIE-10 frecuentes en atención universitaria con `search_text` sin tildes; hasta que pasen T004 y T005

### Infraestructura de la API

- [X] T014 RF16 / CU-12 · RNF05 — En `src/worker/app.ts` sustituir el `console.error("Error no previsto:", error)` por una función nueva en `src/worker/lib/safe-log.ts` que escriba solo nombre y mensaje del motor, sin sentencia ni parámetros, hasta que pase T007
- [X] T015 RF19 / CU-13 · RNF04, RNF05 — Crear `src/worker/services/clinical-audit.ts` (sentencias de inserción para cada acción de data-model), `src/worker/services/clinical-access.ts` (condición SQL "es paciente de" y consulta que lista los pacientes de un médico a partir de sus consultas y citas, sin recorrer todas las cuentas, comprobaciones de dueño y `denyClinical`, que audita y lanza `CLINICAL_ACCESS_DENIED`) y en `src/worker/middleware/role.ts` `requireClinicalRole(role)`, que audita el rechazo y responde `403 CLINICAL_ACCESS_DENIED`, hasta que pase T008

### Datos de prueba y demostración

- [X] T016 [P] RF11, RF16, RF23 / CU-09, CU-12, CU-17 — Crear `tests/worker/clinical-helpers.ts` con utilidades sobre `tests/worker/helpers.ts` y `schedule-helpers.ts`: cita de hoy o pasada para un `now` dado, llegada, medicamento (normal, bajo mínimo, sin stock, vencido), consulta guardada por SQL y lectura de `auditoria_clinica`
- [X] T017 RF11, RF23 / CU-09, CU-17 · RNF05 — Crear `scripts/generate-clinical-seed.ts` → `seed/seed-clinical.sql` (research R14): medicamentos ficticios (alguno bajo el mínimo y uno vencido) y citas de hoy para cada médico, antes y después de la hora de ejecución, sin violar RN07/RN08 (bloques sueltos si hoy no atiende); numerar las citas desde `contador_cita` y actualizarlo; exportar la función que genera el SQL y probar en `tests/worker/seed.test.ts` que, cargadas ambas semillas, no falta ninguna cita y se puede reservar otra; añadir `seed:clinical` y sumarlo a `db:seed:local` en `package.json`

**Checkpoint**: base lista; `npm run db:reset:local` deja médicos con citas de hoy.

---

## Fase 3: US1 — Agenda, llegada e inasistencia (P1) 🎯 MVP

**Objetivo**: el médico ve su agenda y registra quién llegó y quién no.
**Prueba independiente**: quickstart, pasos 1 a 4, 17 y 18.

### Pruebas primero

- [X] T018 [P] [US1] RF11 / CU-09 — `tests/worker/agenda.test.ts` según [agenda.openapi.yaml](./contracts/agenda.openapi.yaml): bloques del día en orden con estado libre, con cita o cerrado y su motivo (FR-001); motivo de consulta solo en `scheduled` y `attended`; semana de lunes a sábado con conteos, también semanas pasadas (FR-002); "Pacientes en espera" por hora de cita con `overdue` tras 3 días (FR-006); nunca aparecen citas de otro médico
- [X] T019 [P] [US1] RF11, RF14 / CU-09 · RN06, RN09 — `tests/worker/attendance.test.ts`: llegada el día de la cita (también antes de la hora) y hasta 3 días después con `lateRecord`; rechazada en citas futuras, al cuarto día, canceladas o `reschedule_required` (FR-003, FR-003a); deshacer llegada solo el día en que se marcó, sin consulta y conservando el borrador (FR-005a); inasistencia rechazada antes de los 10 minutos con la hora permitida, aceptada a los 10 exactos, rechazada con llegada, sin liberar el bloque (FR-004); deshacerla solo el día en que se marcó, también si el estudiante ya reservó otra de la misma especialidad (FR-005); cita ajena `404`; cada acción y anulación queda en `auditoria_clinica` (FR-034); dos peticiones simultáneas dejan un solo cambio
- [X] T020 [P] [US1] RF09, RF10, RF11, RF21 / CU-06, CU-07, CU-09, CU-15 — `tests/worker/affected-arrival.test.ts` (FR-007): con llegada, `canCancel` y `canReschedule` falsos y cancelar o reprogramar `409`; cierres, modificar y dar de baja una programación no la listan como afectada, no retiran su bloque ni cambian su consultorio; suspender, desactivar o cambiar la especialidad del médico sí la incluye aunque ya haya empezado, la pasa a `reschedule_required`, borra `arrived_at` y los borradores del médico, audita `arrival_removed` y cancelarla después no cuenta como cancelación del estudiante; si ya tiene otra activa de la especialidad (futura, también del mismo médico, o por reprogramar), la cita en espera queda `cancelled` con el motivo y `cancel_counts = 0`, y nunca quedan dos activas, tampoco con dos citas en espera
- [X] T021 [US1] RF03, RF11 / CU-03, CU-09 — Crear `tests/worker/clinical-authorization.test.ts`: tabla de rutas clínicas × (sin sesión, estudiante, otro médico, médico dueño, administrador), con las rutas de agenda; rol no permitido `403 CLINICAL_ACCESS_DENIED` auditado y cita ajena `404`
- [X] T022 [P] [US1] RF11 / CU-09 — `tests/ui/AgendaPage.test.tsx`: cambio día/semana, botones según `actions`, confirmación de inasistencia, mensaje con la hora permitida, lista de espera con tiempo transcurrido y "atrasada", operable con teclado; actualizar `tests/ui/Sidebar.test.tsx` y `tests/ui/ProtectedRoutes.test.tsx` para "Agenda de Citas" habilitada

### Implementación

- [X] T023 [US1] RF11 / CU-09 — Crear `src/worker/services/agenda.ts` (día, semana y espera, con `actions` calculadas en el servidor), hasta que pase T018
- [X] T024 [US1] RF11, RF14 / CU-09 · RN06, RN09 — Crear `src/worker/services/attendance.ts`: cuatro operaciones como `UPDATE` condicionado por médico, estado y plazo, con auditoría en el mismo `batch`, `version + 1` y `updated_at = now` (lo usa el trigger de RN07); si no cambia nada, releer y devolver el error específico, hasta que pase T019
- [X] T025 [US1] RF11, RF14 / CU-09 — Crear `src/worker/routes/doctor-agenda.ts` con `requireClinicalRole("doctor")` aplicado solo a sus rutas y montarlo en `src/worker/app.ts`, hasta que pase T021
- [X] T026 [US1] RF09, RF10, RF11, RF21 / CU-06, CU-07, CU-09, CU-15 — Aplicar FR-007: en `src/worker/services/affected.ts` excluir `arrived_at IS NOT NULL` salvo en las operaciones sobre el médico, que incluyen las citas con llegada aunque hayan empezado, limpian la llegada, auditan y borran borradores, cancelando primero las que dejarían dos activas en una especialidad (research R7) (llamadas en `src/worker/services/users.ts`); en `src/worker/services/appointments.ts` excluirlas de `modifiableWhere` y de `actions`; en `src/worker/services/schedules.ts` no retirar ni mover bloques con una cita con llegada; hasta que pase T020 sin romper las pruebas de la feature 002
- [X] T027 [US1] RF11 / CU-09 — Crear `src/react-app/api/agenda.ts` y `src/react-app/pages/AgendaPage.tsx` (vista día y semana, "Pacientes en espera" con "Atender", llegada, inasistencia y deshacer), registrar `/agenda` solo para médicos en `src/react-app/router.tsx` y habilitar "Agenda de Citas" en `src/shared/roles.ts`, hasta que pase T022 (FR-032)

**Checkpoint**: un médico gestiona su día completo sin abrir la ficha.

---

## Fase 4: US2 — Registrar la atención en la ficha (P1)

**Objetivo**: ficha de seis secciones con borrador; al guardar, la cita queda Atendida.
**Prueba independiente**: quickstart, pasos 5 a 7 (sin medicamentos).

### Pruebas primero

- [X] T028 [P] [US2] RF16 / CU-12 — `tests/worker/drafts.test.ts` según [consultations.openapi.yaml](./contracts/consultations.openapi.yaml) (FR-016): se guarda un borrador a medio escribir (número fuera de rango, ítem incompleto); ficha solo de cita propia con llegada (FR-008), con motivo de la reserva y borrador; guardar con `version` 0 y siguientes; versión antigua de otro `editorId` → `409 DRAFT_STALE` sin sobrescribir; reintento del mismo `editorId` aceptado; ficha o borrador de otro médico o de una cita inexistente `404` con el mismo cuerpo y una fila `denied` (FR-029); tras guardar la consulta no existe; el cron borra los de citas sin llegada con el plazo vencido y conserva los de citas con llegada
- [X] T029 [P] [US2] RF16, RF17, RF20 / CU-12, CU-14 — `tests/worker/consultations.test.ts` (sin receta): `GET /doctor/clinical-catalogs` marca `lowStock` solo con stock menor que el mínimo (igual no) y `expired` desde el instante `expires_at`; guarda consulta, signos, diagnósticos, tratamiento, cita `attended`, borra borrador, la saca de la espera y audita, todo o nada (FR-017); mensajes de FR-015; código CIE-10 inexistente rechazado; segundo guardado `409 CONSULTATION_ALREADY_SAVED` y dos en paralelo dejan una consulta (FR-018, SC-007); sin llegada o médico no activo `409`; `draftVersion` antigua de otro `editorId` `409 DRAFT_STALE`, y del mismo `editorId` (respuesta de autoguardado perdida) se guarda; guardado días después marca `lateRecord` y conserva la fecha de la cita como fecha de atención (FR-003a, FR-036); descanso con `DM-AAAA-NNNNN`, 24 h desde la hora de la cita, y su respuesta sin ningún dato clínico, también en un registro tardío con las 24 h ya pasadas; los códigos no se consumen si el batch falla (FR-014, FR-023a)
- [X] T030 [US2] RF03, RF16 / CU-03, CU-12 — Añadir a `tests/worker/clinical-authorization.test.ts` ficha, borrador, guardado, catálogos y `/doctor/rest-certificates/{id}` (ajena o inexistente: mismo `403`); ficha, borrador y guardado de una cita ajena: `404` auditado como `denied` y sin cambios en la base
- [X] T031 [P] [US2] RF16 / CU-12 — `tests/ui/AttentionPage.test.tsx` con temporizadores simulados: seis secciones numeradas con labels; búsqueda CIE-10 sin tildes y "Sin coincidencias en el catálogo"; mensaje de faltantes y foco en el primero; autoguardado a los 5 s del primer cambio sin reiniciarse al seguir escribiendo; hora del último guardado; aviso sin conexión y al salir; aviso de versión más nueva; nada escrito en `localStorage` (FR-016, FR-016a, SC-002)
- [X] T032 [P] [US2] RF16 / CU-12 — `tests/ui/CertificatePrintPage.test.tsx`: código, estudiante, inicio y fin, médico y leyenda sin firma digital; sin diagnóstico (FR-023a)

### Implementación

- [X] T033 [US2] RF16 / CU-12 — Crear `src/worker/services/drafts.ts` (leer ficha y guardar borrador según research R9; cita ajena o inexistente: auditar `denied` antes del `404`, research R3) y añadir a `src/worker/scheduled.ts` la limpieza de borradores vencidos, hasta que pase T028
- [X] T034 [US2] RF16, RF17, RF20 / CU-12, CU-14 — Crear `src/worker/services/consultations.ts`: guardado en un único `batch` con guarda (research R1; la guarda acepta `draftVersion` vigente o el mismo `editorId`), diagnósticos con `json_each`, descanso con `contador_clinico` `DM`, auditoría y borrado del borrador; cita ajena o inexistente: auditar `denied` antes del `404`, hasta que pase T029
- [X] T035 [US2] RF16, RF17 / CU-12 — Crear `src/worker/routes/doctor-consultations.ts` (catálogos CIE-10 y de medicamentos con `lowStock` y `expired`, ficha, borrador, guardado y constancia con registro de acceso) y montarlo en `src/worker/app.ts`, hasta que pase T030 (FR-012, FR-029)
- [X] T036 [P] [US2] RF16 / CU-12 — Crear `src/react-app/components/CatalogCombobox.tsx` (buscador accesible por teclado sobre una lista en memoria, con `normalizeSearchTerm`) y `src/react-app/api/consultations.ts`
- [X] T037 [P] [US2] RF16 / CU-12 — Crear `src/react-app/lib/useDraftAutosave.ts`: cola en serie, temporizador de 5 s que no se reinicia, `editorId` por pestaña (se envía también al guardar la consulta, después de terminar el autoguardado en curso), `fetch` con `keepalive` al salir, estados guardado/pendiente/sin conexión/versión antigua y advertencia antes de salir; sin almacenamiento en el equipo (FR-016, FR-016a)
- [X] T038 [US2] RF16, RF17 / CU-12 — Crear `src/react-app/pages/AttentionPage.tsx` y las secciones en `src/react-app/pages/attention/` según `06-portal-medico.png` (encabezado del médico, tarjeta del estudiante, secciones 1 a 4 y 6, tratamiento de la 5, "Guardar Consulta"), registrar `/agenda/atencion/:appointmentId` en `src/react-app/router.tsx`, hasta que pase T031 (FR-008 a FR-015)
- [X] T039 [US2] RF16 / CU-12 · RNF05 — Crear `src/react-app/pages/print/CertificatePrintPage.tsx` con `@page` A4 en `src/react-app/styles/base.css`, ruta `/imprimir/descanso/:id` para médico y estudiante (los datos del estudiante llegan con T053), y, al guardar, volver a `/agenda` con confirmación y enlace a la constancia (desde US3 el destino es la consulta guardada), hasta que pase T032

**Checkpoint**: flujo espera → atención → cita Atendida.

---

## Fase 5: US3 — Emitir una receta digital (P2)

**Objetivo**: receta con código al guardar, complementaria, anulación e impresión.
**Prueba independiente**: quickstart, pasos 7 y 9 (recetas) y 11.

### Pruebas primero

- [X] T040 [P] [US3] RF23, RF24 / CU-17 · RN12 — `tests/worker/prescriptions.test.ts` según [prescriptions.openapi.yaml](./contracts/prescriptions.openapi.yaml): receta `R-AAAA-NNNNN` en el mismo batch de la consulta y ninguna sin ítems; medicamento vencido `409 MEDICATION_EXPIRED` sin guardar nada; sin stock o bajo mínimo se acepta; el stock no cambia (FR-020 a FR-022); complementaria hasta 3 días desde el guardado, máximo 2 vigentes, `requestId` repetido devuelve la misma, genera adenda automática y no cambia la consulta (FR-022a); anulación solo por quien la emitió, en plazo y una vez, con adenda (FR-022b); datos imprimibles con N° de historia, código de cita, diagnóstico principal y marca de complementaria (FR-023); auditoría de emisión, anulación y acceso; `GET /doctor/consultations/{id}` devuelve todo el contenido de la consulta (signos, diagnósticos, tratamiento, receta, descanso y adendas)
- [X] T041 [US3] RF03, RF23 / CU-03, CU-17 — Añadir a `tests/worker/clinical-authorization.test.ts`: **un médico no puede emitir ni anular recetas de consultas ajenas** (`403 CLINICAL_ACCESS_DENIED`, sin cambios en la base) ni ver recetas de quien no es su paciente; consulta de un paciente: acceso auditado
- [X] T042 [P] [US3] RF23 / CU-17 — Ampliar `tests/ui/AttentionPage.test.tsx` (agregar y quitar ítems, medicamento repetido impedido, aviso de stock bajo, vencido no seleccionable, indicaciones obligatorias) y crear `tests/ui/ConsultationPage.test.tsx` (receta complementaria con aviso de medicamento repetido, anular con motivo, botones solo según `actions` y `canAnnul`)
- [X] T043 [P] [US3] RF23 / CU-17 — `tests/ui/PrescriptionPrintPage.test.tsx`: todos los datos de FR-023, leyenda sin firma digital y "ANULADA – NO VÁLIDA" con motivo y fecha

### Implementación

- [X] T044 [US3] RF23 / CU-17 · RN12 — Crear `src/worker/services/prescriptions.ts` (sentencias de emisión con contador `R`, complementaria, anulación y datos imprimibles) e integrar la receta principal en el `batch` y la guarda de `src/worker/services/consultations.ts`, hasta que pase T040
- [X] T045 [US3] RF19, RF23 / CU-13, CU-17 — Crear `src/worker/services/clinical-record.ts` con la lectura de consultas con todos sus datos (consultas fijas por página, usando `inList`), usada aquí para una sola consulta y después por el historial
- [X] T046 [US3] RF23 / CU-17 — Crear `src/worker/routes/doctor-prescriptions.ts` (`GET /doctor/consultations/{id}`, complementaria, receta y anulación, con control por recurso y registro de acceso) y montarlo en `src/worker/app.ts`, hasta que pase T041 (FR-029)
- [X] T047 [P] [US3] RF23 / CU-17 — Crear `src/react-app/components/PrescriptionItemsEditor.tsx` y usarlo en la sección 5 de `src/react-app/pages/AttentionPage.tsx`
- [X] T048 [US3] RF19, RF23 / CU-13, CU-17 — Crear `src/react-app/components/ConsultationDetail.tsx`, `src/react-app/components/PrescriptionCard.tsx`, `src/react-app/pages/ConsultationPage.tsx` (ruta `/agenda/consultas/:id`, destino tras guardar, con complementaria y anulación) y `src/react-app/api/clinical.ts`, hasta que pase T042
- [X] T049 [US3] RF23 / CU-17 — Crear `src/react-app/pages/print/PrescriptionPrintPage.tsx`, ruta `/imprimir/receta/:id` para médico y estudiante (los datos del estudiante llegan con T053), hasta que pase T043 (SC-010)

**Checkpoint**: receta emitida, corregible e imprimible.

---

## Fase 6: US4 — Mi historial clínico y mis recetas (P2)

**Objetivo**: el estudiante ve su expediente.
**Prueba independiente**: quickstart, pasos 10 a 12.

### Pruebas primero

- [X] T050 [P] [US4] RF19, RF23 / CU-13, CU-17 — `tests/worker/clinical-record.test.ts` (parte del estudiante) según [clinical-record.openapi.yaml](./contracts/clinical-record.openapi.yaml): tarjeta con N° de historia y antecedentes, conteos, 10 atenciones por página ordenadas por fecha de atención, todo el contenido de cada consulta, sin borradores y con `actions` en falso (FR-027, FR-030); recetas de la más reciente a la más antigua (FR-031); estudiante sin atenciones
- [X] T051 [US4] RF03, RF19 / CU-03, CU-13 · RNF05 — Añadir a `tests/worker/clinical-authorization.test.ts`: **un estudiante no puede leer el historial, la consulta, la receta ni la constancia de otro** (mismo `403` que para un id inexistente, sin datos y auditado); médico y administrador no usan las rutas `/me/...` clínicas (SC-005)
- [X] T052 [P] [US4] RF19, RF23 / CU-13, CU-17 — `tests/ui/ClinicalRecordPage.test.tsx`: título "Expediente Clínico & Farmacología", dos pestañas con conteo, `/recetas` abre la segunda, antecedentes "No registrado", "Todavía no tienes atenciones registradas", acordeón con teclado y marcas de descanso y registro tardío

### Implementación

- [X] T053 [US4] RF19, RF23 / CU-13, CU-17 — Ampliar `src/worker/services/clinical-record.ts` y crear `src/worker/routes/me-clinical.ts` (historial, recetas, receta y constancia propias) y montarlo en `src/worker/app.ts`, hasta que pasen T050 y T051
- [X] T054 [P] [US4] RF19 / CU-13 — Crear `src/react-app/components/PatientCard.tsx` y `src/react-app/components/ConsultationAccordion.tsx` (usa `ConsultationDetail`) según `04-historial-clinico-recetas.png`, con iniciales en lugar de foto
- [X] T055 [US4] RF19, RF23 / CU-13, CU-17 — Crear `src/react-app/pages/ClinicalRecordPage.tsx`, rutas `/historial` y `/recetas`, habilitar ambos menús del estudiante en `src/shared/roles.ts` (separar la entrada compartida con el médico) y actualizar `tests/ui/Sidebar.test.tsx`, hasta que pase T052 (FR-032)

**Checkpoint**: flujo completo médico → estudiante.

---

## Fase 7: US5 — Historial de un paciente (P2)

**Objetivo**: el médico consulta antecedentes y atenciones de sus pacientes.
**Prueba independiente**: quickstart, pasos 8 (consulta), 13 y 14.

### Pruebas primero

- [X] T056 [P] [US5] RF19 / CU-13 — Ampliar `tests/worker/clinical-record.test.ts`: búsqueda por nombre, apellidos o código sin tildes, solo pacientes propios y máximo 20, incluidos estudiantes desactivados (FR-028); historial completo de todas las especialidades; cada apertura deja `viewed` y, si el registro falla, no se devuelven datos (FR-029)
- [X] T057 [US5] RF03, RF19 / CU-03, CU-13 · RNF05 — Añadir a `tests/worker/clinical-authorization.test.ts` búsqueda e historial: no paciente e id inexistente responden el mismo `403` auditado; estudiante y administrador denegados
- [X] T058 [P] [US5] RF19 / CU-13 — `tests/ui/PatientRecordPage.test.tsx`: buscador, resultados, historial, y "Ver Historial Clínico" desde la ficha en un panel que no desmonta el formulario ni pierde lo escrito

### Implementación

- [X] T059 [US5] RF19 / CU-13 — Ampliar `src/worker/services/clinical-record.ts` y crear `src/worker/routes/doctor-patients.ts` (búsqueda e historial; la búsqueda parte de los pacientes del médico y filtra después por nombre o código) y montarlo en `src/worker/app.ts`, hasta que pasen T056 y T057
- [X] T060 [US5] RF19 / CU-13 — Crear `src/react-app/pages/PatientSearchPage.tsx` (consulta solo cuando se deja de escribir), `src/react-app/pages/PatientRecordPage.tsx` y `src/react-app/components/PatientRecordDialog.tsx`; `/historial` muestra la vista según el rol y `/historial/:studentId` es solo del médico en `src/react-app/router.tsx`; botón "Ver Historial Clínico" en `src/react-app/pages/AttentionPage.tsx`; habilitar el menú del médico en `src/shared/roles.ts`; hasta que pase T058 (FR-032)

**Checkpoint**: el médico atiende con los antecedentes a la vista.

---

## Fase 8: US6 — Antecedentes y adendas (P3)

**Objetivo**: corregir antecedentes con auditoría y añadir adendas.
**Prueba independiente**: quickstart, pasos 8 (edición), 9 (adenda) y 15.

### Pruebas primero

- [X] T061 [P] [US6] RF18, RF20 / CU-14 — `tests/worker/antecedents.test.ts`: cambio aplicado con una fila de auditoría por campo modificado (valor anterior y nuevo, autor, fecha) y "actualizado por"; versión antigua `409 ANTECEDENTS_CHANGED` sin sobrescribir; sin cambios no audita; valores fuera de lista o de longitud rechazados (FR-025, FR-026)
- [X] T062 [P] [US6] RF17, RF18 / CU-12, CU-14 — `tests/worker/addenda.test.ts`: adenda de 5 a 1000 caracteres con autor y fecha en consulta propia; la consulta no cambia; sigue permitida tras cambiar de especialidad (FR-019, FR-034)
- [X] T063 [US6] RF03, RF18 / CU-03, CU-14 — Añadir a `tests/worker/clinical-authorization.test.ts`: **un médico no puede agregar adendas ni modificar consultas ajenas**, ni editar antecedentes de quien no es su paciente; no existe ninguna ruta `PUT`, `PATCH` ni `DELETE` sobre consultas (SC-006)
- [X] T064 [P] [US6] RF18 / CU-14 — Ampliar `tests/ui/PatientRecordPage.test.tsx` y `tests/ui/ConsultationPage.test.tsx`: formulario de antecedentes con labels, aviso de conflicto, "Actualizado por … el …" y alta de adenda

### Implementación

- [X] T065 [US6] RF18, RF20 / CU-14 — Añadir la edición de antecedentes a `src/worker/services/clinical-record.ts` y `src/worker/routes/doctor-patients.ts`, hasta que pase T061
- [X] T066 [US6] RF17 / CU-12, CU-14 — Añadir `POST /doctor/consultations/{id}/addenda` en `src/worker/services/consultations.ts` y `src/worker/routes/doctor-consultations.ts`, hasta que pasen T062 y T063
- [X] T067 [US6] RF18 / CU-14 — Crear `src/react-app/components/AntecedentsDialog.tsx` y `src/react-app/components/AddendumForm.tsx` y usarlos en `PatientRecordPage.tsx`, `ConsultationPage.tsx` y `ConsultationDetail.tsx`, hasta que pase T064

**Checkpoint**: las seis historias funcionan.

---

## Fase 9: Cierre y calidad transversal

- [X] T068 RF16, RF18, RF23 / CU-12, CU-14, CU-17 · RNF05 — Ampliar `scripts/generate-clinical-seed.ts` con antecedentes, tres atenciones de `estudiante1.demo@unsch.edu.pe` (una con receta y otra con descanso), consultas de otros estudiantes y contadores coherentes; comprobar en `tests/worker/seed.test.ts` que no hay datos reales ni de los prototipos (FR-037)
- [X] T069 RF03 / CU-03 · RNF04, RNF05 — Revisar `tests/worker/clinical-authorization.test.ts` contra la matriz de FR-033 y [contracts/README.md](./contracts/README.md) y añadir una comprobación que falle si una ruta de `/doctor/` o `/me/` clínica no está en la tabla de la prueba
- [X] T070 [P] RF11, RF19 / CU-09, CU-13 · RNF02 — `tests/worker/performance-clinical.test.ts`: con volumen (p. ej. 200 atenciones de un estudiante y 500 pacientes de un médico entre 15 000 cuentas), comprobar con `meta.rows_read` que la búsqueda no recorre todas las cuentas y que agenda, búsqueda e historial usan un número fijo de consultas y responden por debajo de 500 ms (SC-009)
- [X] T071 [P] RF11, RF16, RF19, RF23 / CU-09, CU-12, CU-13, CU-17 · RNF06 — Revisar con teclado y `axe-core` agenda, ficha, consulta, expediente, historial del paciente e impresiones a 375 y 1440 px, sin desplazamiento horizontal, y corregir (SC-011, SC-012)
- [X] T072 RF16, RF19 / CU-12, CU-13 · RNF01 — Verificación visual contra `docs/contexto/ui/06-portal-medico.png` y `docs/contexto/ui/04-historial-clinico-recetas.png` a 1440 y 375 px; corregir diferencias y documentar las deliberadas en `specs/003-clinical-records-prescriptions/visual-review.md`
- [X] T073 RF23 / CU-17 — Comprobar que receta (con 10 ítems de texto máximo) y constancia salen en una sola hoja A4 y ajustar los estilos de impresión en `src/react-app/styles/base.css` y en `src/react-app/pages/print/` (SC-010)
- [ ] T074 RF11, RF14, RF16–RF20, RF23 / CU-09, CU-12–CU-14, CU-17 — Ejecutar `npm run db:reset:local`, recorrer [quickstart.md](./quickstart.md), revisar que no quede nada clínico en el almacenamiento del navegador, anotar resultados en `visual-review.md`, medir SC-001 (atención completa en menos de 5 minutos), SC-008 (búsqueda CIE-10 y de medicamentos en menos de 1 s con 2 caracteres) y SC-009 (agenda, ficha e historial en menos de 2,5 s con 4G simulada) y marcar la spec como "Implementada"
- [X] T075 RF16 / CU-12 — Cerrar con `npm run check` y `npm run build` sin errores y actualizar `README.md` con las pantallas nuevas y cómo probar el flujo médico

- [X] T076 RF16 / CU-12 · constitución IX — Crear `.github/workflows/ci.yml` mínimo: en cada Pull Request, `npm ci` y `npm run check`, sin claves ni despliegue

---

## Dependencias y orden

```text
Fase 1 → Fase 2 → US1 → US2 → US3 → US4 → US5 → US6 → Cierre
```

- **US1** solo necesita la base.
- **US2** necesita la llegada de US1.
- **US3** extiende el guardado de US2.
- **US4** necesita consultas guardadas (US2) y reutiliza `ConsultationDetail` y la lectura de US3.
- **US5** reutiliza la tarjeta y el acordeón de US4.
- **US6** necesita las pantallas de US3 y US5.
- Se hacen en secuencia porque comparten `clinical-authorization.test.ts`, `clinical-record.ts`,
  `router.tsx` y `roles.ts`.

## Paralelismo

Dentro de una fase se pueden hacer juntas las tareas marcadas [P]:

| Fase | En paralelo |
|---|---|
| Base | T003–T007 (pruebas); T010 y T011 |
| US1 | T018, T019, T020, T022 |
| US2 | T028, T029, T031, T032; después T036 y T037 |
| US3 | T040, T042, T043; T047 |
| US4 | T050 y T052; T054 |
| US5 | T056 y T058 |
| US6 | T061, T062, T064 |
| Cierre | T070 y T071 |

## Estrategia

- **MVP**: base + US1. Ya registra el resultado de las citas, que hoy quedan "Pendientes de registro".
- **Mínimo demostrable de la feature**: hasta US4 (paciente en espera → atención → receta → historial
  del estudiante).
- Entrega incremental: al cerrar cada historia, `npm run check` y su prueba independiente.
