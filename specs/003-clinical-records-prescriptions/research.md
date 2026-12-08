# Investigación y decisiones (feature 003)

Stack y arquitectura: los de las features 001 y 002, sin dependencias nuevas. No quedan puntos
`NEEDS CLARIFICATION`.

## R1. Guardar la consulta en un solo batch

- **Decisión**: un `batch` de D1 que empieza con la guarda (`guardia_operacion`, ya existente) y luego
  inserta consulta, signos vitales, diagnósticos, tratamiento, receta con sus detalles y descanso,
  pasa la cita a `attended`, borra el borrador y escribe la auditoría. La guarda exige: cita del
  médico, `scheduled`, con llegada, sin consulta, borrador no superado por otra pestaña (la regla de
  R9, con `draftVersion` y `editorId`) y ningún medicamento vencido. Diagnósticos y detalles se insertan con una sentencia cada uno (`json_each`).
- **Razón**: FR-017 pide todo o nada; D1 no tiene transacciones interactivas. Pocas sentencias evitan
  depender de cómo cuenta el plan gratuito las consultas de un batch.
- **Alternativas**: sentencias sueltas con compensación (deja estados parciales).
- **El "historial se actualiza" (RF20)**: no hay copia que actualizar; el historial es la lectura de
  las consultas del estudiante, así que queda al día en la misma operación.

## R2. Una consulta por cita e inmutabilidad

- **Decisión**: índice único `consulta(cita_id)`; triggers `BEFORE UPDATE/DELETE` que abortan en
  `consulta`, `signos_vitales`, `diagnostico`, `tratamiento`, `detalle_receta`, `descanso_medico`,
  `adenda` y `auditoria_clinica`. `receta` solo admite pasar una vez a anulada.
- **Razón**: FR-018, FR-019 y FR-034 no pueden depender solo del código.

## R3. Autorización por recurso

- **Decisión**: un único módulo `services/clinical-access.ts` con la condición SQL "es paciente de"
  (FR-028) y las comprobaciones de dueño. Rutas separadas por rol (`/me/...` y `/doctor/...`).
  Recurso clínico ajeno o inexistente: `403 CLINICAL_ACCESS_DENIED`, con el mismo cuerpo en ambos
  casos. Operaciones sobre citas ajenas: `404`, como en la feature 002.
  La ficha, el borrador y el guardado de una cita ajena o inexistente exponen datos clínicos: antes
  del `404` registran `denied` (FR-029), con `resource_type = appointment` y el estudiante si la cita
  existe.
- **Razón**: FR-035 pide "acceso denegado" sin revelar existencia; una sola definición de "paciente"
  evita divergencias entre búsqueda, historial y edición.
- La búsqueda parte de las consultas y citas del médico y luego filtra por nombre o código; nunca
  recorre todas las cuentas (límite diario de filas leídas de D1). El cliente espera a que se deje de
  escribir antes de consultar.
- **Alternativas**: `404` para todo (menos fiel a SC-005 y a la prueba del analista).

## R4. Auditoría en una sola tabla

- **Decisión**: `auditoria_clinica`, solo inserción, para cambios (llegada, inasistencia, consulta,
  receta, antecedentes, adenda) y para accesos y denegaciones. Realiza las entidades
  `CambioAntecedente` y `AccesoHistorial` de la spec.
- Los rechazos por rol en rutas clínicas también se registran (middleware propio en lugar de
  `requireRole`). Sin sesión no hay usuario, así que no se registra.
- El acceso se registra antes de responder; si el registro falla, no se entregan datos.
- Las lecturas del estudiante sobre sus propios datos no se registran (FR-029 habla del médico y de
  las denegaciones).

## R5. Sin datos clínicos en registros técnicos

- **Hallazgo**: `app.onError` escribe el error completo y Drizzle incluye en su mensaje la consulta y
  **sus parámetros** (`Failed query … params: …`). Con `observability` activada, un fallo al guardar
  dejaría texto clínico en los registros.
- **Decisión**: registrar solo el nombre del error y el mensaje del motor (sin consulta ni
  parámetros), mediante una función probada, para todas las rutas (FR-035). Los términos de búsqueda
  de diagnósticos y medicamentos no viajan al servidor (R8).

## R6. Trigger de especialidad (RN07) frente a llegada e inasistencia

- **Hallazgo**: `cita_one_active_per_specialty_update` se dispara en cualquier `UPDATE` que deje la
  cita `scheduled`. Una cita que ya empezó no cuenta como activa, así que el estudiante puede reservar
  otra de la misma especialidad; después, marcar "Llegó" o deshacer una inasistencia en la antigua
  abortaría con `RN07_SPECIALTY`.
- **Segundo caso**: con una cita en "reprogramación requerida" y otra futura de la especialidad,
  cualquier `UPDATE` de la futura abortaría. FR-007 ya impide llegar a ese estado (R7); el trigger
  queda además protegido.
- **Decisión**: la migración reemplaza ese trigger por uno `BEFORE UPDATE OF status, starts_at,
  especialidad_id` que además exige `NEW.starts_at > NEW.updated_at`. Llegada y cambio de consultorio
  no lo disparan; reservar y reprogramar siguen protegidos. Como la condición usa `updated_at`, toda
  operación que cambie `status` DEBE actualizarlo.

## R7. Llegada en la tabla `cita` y efecto sobre la feature 002

- **Decisión**: columnas `arrived_at`, `arrival_late` y `no_show_at`; el estado no cambia. Las
  operaciones son `UPDATE` condicionados (mismo patrón que cancelar), con auditoría en el mismo batch.
- Cambios obligados en la feature 002 (FR-007):
  - cancelar y reprogramar excluyen citas con llegada;
  - cierres y cambios de horario no las marcan como afectadas, ni retiran su bloque, ni cambian su
    consultorio;
  - suspender, desactivar o cambiar de especialidad al médico afecta además a sus citas con llegada,
    aunque ya hayan empezado, borra la llegada y sus borradores;
  - de esas citas con llegada, la que dejaría dos activas en una especialidad se cancela en el mismo
    batch (`cancel_counts = 0`, `cancel_late = 0`, autor el administrador), antes de marcar las demás;
    si hay varias en espera y ninguna otra activa, solo la más reciente queda por reprogramar.

## R8. Catálogos CIE-10 y medicamentos

- **Decisión**: el médico los descarga completos una vez (`GET /doctor/clinical-catalogs`) y filtra en
  el navegador con `normalizeSearchTerm`.
- **Razón**: unos 60 códigos y pocas decenas de medicamentos; cumple SC-008 sin peticiones por tecla.
- El CIE-10 va en una migración (todos los entornos); los medicamentos, en la semilla local y demo.
  En producción el catálogo de medicamentos queda vacío hasta la feature 004.

## R9. Borrador y autoguardado

- **Decisión**: `borrador_consulta` con el contenido en JSON, `version` y `editor_id` (aleatorio por
  pestaña). El cliente guarda a los 5 s del primer cambio pendiente (sin reiniciar el contador al
  seguir escribiendo), en serie, y al salir con `fetch(..., { keepalive: true })`. El servidor acepta
  si la versión coincide o el último guardado fue de la misma pestaña; si no, `409 DRAFT_STALE`.
  "Guardar Consulta" aplica la misma regla. El borrador tiene su propio esquema, que solo limita
  tamaños: admite números a medio escribir e ítems de receta incompletos.
- **Razón**: cumple los 10 s de FR-016 y no confunde un reintento propio con otro equipo.
- Nada se guarda en el equipo: solo memoria; sin `localStorage` ni IndexedDB (FR-016a). Salir con
  cambios sin guardar muestra una advertencia.
- Borrado: trigger al pasar la cita a cancelada o "reprogramación requerida"; en el batch al guardar;
  y el cron diario para las citas sin llegada con el plazo vencido.

## R10. Plazos

- **Decisión**: funciones puras en `src/shared/clinical.ts` sobre `datetime.ts`: fin del plazo de 3
  días = 00:00 de Lima del cuarto día; tolerancia = `startsAt + 10 min` (el límite exacto vale);
  "registro tardío" = la fecha de Lima del registro es posterior a la de la cita. El servidor las
  aplica con su reloj (FR-036).

## R11. Número de historia

- **Decisión**: un trigger `AFTER INSERT ON estudiante` crea el historial y sus antecedentes; la
  migración los crea para los existentes. El año sale de `usuario.created_at` en hora de Lima
  (UTC−5, Perú no usa horario de verano), con una prueba en el cambio de año contra
  `utcToLimaParts`.
- **Razón**: garantiza FR-024 para el alta, la semilla y las pruebas, sin tocar cada origen.
- **Alternativas**: crearlo en `createUser` (la semilla y los datos directos quedarían sin historial).
- Al crear los historiales de los estudiantes existentes, la migración deja `contador_clinico` en el
  último número usado de cada año; si no, la siguiente alta chocaría.
- El correlativo usa al menos 4 dígitos; pasado 9999 en un año tendrá 5.

## R12. Códigos y reintentos

- **Decisión**: `contador_clinico(kind, year)` para `HC`, `R` y `DM`, incrementado dentro del mismo
  batch, así un fallo no consume número. Doble "Guardar Consulta": la segunda recibe
  `409 CONSULTATION_ALREADY_SAVED`. Receta complementaria: `requestId` único para que un reintento no
  emita dos.
- Máximo 10 ítems: `CHECK` de posición 1–10 con índice único; máximo 2 complementarias vigentes:
  trigger.

## R13. Impresión

- **Decisión**: páginas propias para receta y constancia, con CSS de impresión (`@page` A4) y
  `window.print()`, como el ticket de la feature 002. Sin librerías de PDF (SC-010). La receta anulada
  imprime la marca "ANULADA – NO VÁLIDA".

## R14. Datos de demostración

- **Decisión**: `scripts/generate-clinical-seed.ts` → `seed/seed-clinical.sql` (ignorado por git), con
  fechas relativas: medicamentos (alguno bajo el mínimo y uno vencido), antecedentes, consultas con
  recetas y un descanso, y citas de hoy para cada médico, unas antes y otras después de la hora de
  ejecución. Si hoy un médico no atiende, la semilla crea bloques sueltos de hoy en su programación.
- Los códigos de las citas nuevas salen de `contador_cita` y lo actualizan, para no repetir los de la
  semilla de horarios ni bloquear la siguiente reserva.
- Todo ficticio (constitución IV).
