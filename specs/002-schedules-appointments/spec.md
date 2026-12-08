# Especificación de feature: Horarios de atención y gestión de citas médicas del estudiante

**Rama de la feature**: `002-schedules-appointments`

**Creada**: 2026-12-07

**Estado**: Implementada

**Entrada**: Feature 002 del "Sistema Web de Gestión de Citas de Bienestar Universitario UNSCH".
Fuente de verdad: `docs/contexto/requisitos.md` (secciones 6, 7 y 8) y las pantallas
`docs/contexto/ui/01-horarios-reserva.png`, `02-mis-citas.png` y `03-dashboard-estudiante.png`.
Casos de uso: CU-04, CU-05, CU-06, CU-07, CU-08 y CU-15 (RF07–RF10, RF12, RF21).

**Qué y por qué**: los estudiantes pierden tiempo yendo a la oficina para saber si hay atención, y se
generan citas duplicadas o con cruces. Necesitan ver la disponibilidad real y reservar, cancelar o
reprogramar en línea, y la Dirección de Bienestar Universitario (DBU) necesita administrar la agenda
de cada médico.

## Clarificaciones (Clarifications)

### Sesión 2026-12-07

- P: ¿Qué pasa con las citas programadas afectadas por un cierre, un cambio de agenda o la baja de un
  médico? → R: Quedan en "Reprogramación requerida", con el motivo de la DBU; el estudiante elige otro
  horario o cancela, sin que cuente en su contra (FR-012, FR-012a). Decisión revisada durante el plan:
  reemplaza la cancelación automática acordada inicialmente.
- P: ¿Se confirma RN07? → R: Sí, completa: sin citas programadas que se crucen y máximo una cita
  activa por especialidad (FR-019).
- P: ¿Qué efecto tiene el límite de 2 cancelaciones por ciclo (RN05)? → R: Es solo informativo:
  contador y aviso; nunca impide cancelar ni reservar (FR-026).
- P: ¿Cuántos días calendario dura la suspensión de reservas por 2 inasistencias injustificadas
  (RN04)? → R: 30 días calendario; la cifra de 15 días del prototipo de reserva se descarta (FR-016,
  FR-034).
- P: Si un estudiante es suspendido cuando ya tiene citas futuras, ¿qué pasa con ellas? → R: Se
  conservan; puede asistir o cancelarlas, pero no reprogramarlas (FR-022).
- P: ¿Cómo indica el administrador el consultorio al definir un horario? → R: Lo elige de una lista
  fija de consultorios precargada con el sistema, sin pantalla para editarla (FR-002, FR-005).
- P: ¿Con cuánta anticipación mínima puede reservarse un bloque libre? → R: Mientras no haya empezado,
  con un aviso previo si faltan menos de 24 horas (FR-018).
- P: ¿Qué pasa si el administrador cambia la especialidad de un médico con horarios o citas futuras?
  → R: Se permite con confirmación; sus horarios futuros se dan de baja y sus citas futuras quedan en
  "Reprogramación requerida" (FR-012).
- P: ¿Con cuánta anticipación se publican los bloques? → R: Los de las próximas 4 semanas; la ventana
  avanza cada día (FR-003).
- P: ¿Qué puede hacer el administrador con los horarios de un médico suspendido o inactivo? → R: Consultarlos
  y darlos de baja para liberar el consultorio; no crear ni modificar (hallazgo H1 del análisis, FR-006).

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia de usuario 1 - Definir la agenda de atención de cada médico (Prioridad: P1)

El administrador de la DBU define para cada médico qué días atiende, en qué turnos (mañana o tarde),
en qué rango horario y en qué consultorio, durante un periodo de vigencia. El sistema genera a partir
de ello los bloques de 30 minutos que los estudiantes podrán reservar.
Trazabilidad: **RF21 / CU-15; RN01**.

**Por qué esta prioridad**: sin agenda no existe disponibilidad que consultar ni citas que reservar.

**Prueba independiente**: con el administrador de demostración, definir la agenda semanal de un
médico, comprobar los bloques generados e intentar registrar una programación que se cruce.

**Escenarios de aceptación**:

1. **Dado** un administrador en la sección "Gestión de Horarios de Atención", **Cuando** elige un
   médico, marca lunes y miércoles, turno mañana de 08:00 a 12:00, un consultorio y un periodo de
   vigencia, y guarda, **Entonces** el sistema genera 8 bloques de 30 minutos por cada lunes y
   miércoles de la vigencia que caiga en las próximas 4 semanas y muestra cuántos bloques creó.
2. **Dado** un médico con atención los lunes de 08:00 a 12:00, **Cuando** el administrador intenta
   registrarle otra programación para esos lunes que se superpone con ese rango, **Entonces** no se
   guarda y se indica con qué programación se cruza (día, rango y vigencia).
3. **Dado** un consultorio ocupado por un médico en un día y rango, **Cuando** el administrador
   intenta programar a otro médico en el mismo consultorio con un rango superpuesto, **Entonces** no
   se guarda y se indica el cruce.
4. **Dado** el formulario de programación, **Cuando** la hora de fin no es posterior a la de inicio,
   el rango no está compuesto por bloques completos de 30 minutos, o cae fuera de los días u horario
   de la especialidad del médico, **Entonces** no se guarda y el error se indica en el campo.
5. **Dado** una programación sin citas reservadas, **Cuando** el administrador la modifica o la da de
   baja, **Entonces** los bloques futuros se actualizan en consecuencia y los pasados no cambian.
6. **Dado** un estudiante o un médico, **Cuando** intenta abrir la gestión de horarios o ejecutar
   cualquiera de sus operaciones, **Entonces** el sistema le niega el acceso.

---

### Historia de usuario 2 - Consultar los horarios disponibles (Prioridad: P1)

El estudiante elige especialidad y médico y ve, sin ir a la oficina, cuántos cupos hay en el mes, en
la semana y en cada día, y qué bloques están libres.
Trazabilidad: **RF08 / CU-04; RN01, RN08**.

**Por qué esta prioridad**: es la respuesta directa al problema de desconocer la disponibilidad real
y es el punto de partida de la reserva.

**Prueba independiente**: con la agenda de demostración, entrar como estudiante a "Horarios
Disponibles", recorrer semanas y comparar los cupos con las citas existentes.

**Escenarios de aceptación**:

1. **Dado** un estudiante en "Horarios Disponibles", **Cuando** elige una especialidad y un médico,
   **Entonces** ve las tarjetas "Disponibles" y "Ocupados" del mes mostrado, la tarjeta del médico y
   el calendario de la semana con los cupos libres de cada día.
2. **Dado** el calendario semanal, **Cuando** selecciona un día con atención, **Entonces** ve los
   bloques de 30 minutos agrupados en turno mañana y turno tarde, cada uno identificado como
   Disponible, Seleccionado, Ocupado o No disponible, con la leyenda correspondiente.
3. **Dado** un día cuyos bloques están todos reservados, **Cuando** se muestra el calendario,
   **Entonces** ese día aparece como "Agotado".
4. **Dado** un médico sin programación en la semana mostrada, **Cuando** se consulta, **Entonces** se
   muestra el mensaje "No hay horarios disponibles" y se puede avanzar a otra semana.
5. **Dado** un bloque reservado por otro estudiante, **Cuando** se muestra la cuadrícula, **Entonces**
   aparece como Ocupado sin revelar ningún dato de quién lo reservó.
6. **Dado** un bloque cuya hora de inicio ya pasó o que fue cerrado por la DBU, **Cuando** se muestra,
   **Entonces** aparece como No disponible y no puede seleccionarse.
7. **Dado** la lista de especialidades, **Cuando** el estudiante la consulta, **Entonces** el Tópico
   de Urgencias aparece como información (atención las 24 horas, todos los días, sin cita) y no
   ofrece médicos, bloques ni reserva.

---

### Historia de usuario 3 - Agendar una cita en tres pasos (Prioridad: P1)

El estudiante reserva un bloque mediante un asistente de 3 pasos (Especialidad & Médico → Fecha &
Horario → Confirmación & Ticket) y obtiene un código de cita y un ticket imprimible.
Trazabilidad: **RF07 / CU-05; RN01, RN02, RN03, RN07, RN08, RN11; RNF01**.

**Por qué esta prioridad**: es el valor central del sistema y elimina las visitas presenciales y las
dobles reservas.

**Prueba independiente**: reservar un bloque libre con un estudiante de demostración, imprimir el
ticket, intentar reservar el mismo bloque desde otra sesión y probar con el estudiante suspendido.

**Escenarios de aceptación**:

1. **Dado** un estudiante habilitado, **Cuando** elige especialidad y médico (paso 1) y luego fecha y
   bloque disponible (paso 2), **Entonces** el panel "Resumen de Cita Médica" muestra sus datos, la
   especialidad, el profesional, la fecha, el horario y el consultorio elegidos.
2. **Dado** el resumen completo, **Cuando** no ha marcado la aceptación del reglamento, **Entonces**
   la cita no puede confirmarse y se indica que la aceptación es obligatoria.
3. **Dado** el resumen completo y el reglamento aceptado, **Cuando** pulsa "Confirmar Cita Médica"
   (con o sin motivo de consulta), **Entonces** la cita se registra como Programada, el bloque pasa a
   Ocupado y el paso 3 muestra el éxito con un código único (p. ej. `C-2026-00123`).
4. **Dado** una cita recién confirmada, **Cuando** el estudiante elige imprimir o descargar el ticket,
   **Entonces** obtiene un documento con el código, sus datos, especialidad, médico, fecha, hora,
   consultorio y las indicaciones de asistencia.
5. **Dado** un bloque que otro estudiante reservó mientras este completaba el asistente, **Cuando**
   intenta confirmarlo, **Entonces** la reserva se impide, se le avisa que el horario acaba de ser
   reservado, la cuadrícula se actualiza y conserva especialidad, médico, fecha y motivo para elegir
   otro bloque.
6. **Dado** un estudiante que avanzó en el asistente, **Cuando** retrocede a un paso anterior y vuelve
   sin cambiar la selección, **Entonces** todo lo elegido y escrito se conserva.
7. **Dado** un estudiante con una selección hecha, **Cuando** pulsa "Limpiar Selección", **Entonces**
   se borran el bloque, el motivo y la aceptación.
8. **Dado** un estudiante con una penalidad activa, **Cuando** abre la reserva, **Entonces** ve que
   está suspendido, el motivo y la fecha de fin, puede consultar la disponibilidad, pero no puede
   confirmar ninguna reserva.
9. **Dado** un estudiante cuya penalidad terminó o fue revocada, **Cuando** abre la reserva,
   **Entonces** puede reservar con normalidad.
10. **Dado** un estudiante con una cita activa en una especialidad, **Cuando** intenta reservar otra
    en la misma especialidad, **Entonces** se le impide y se le indica la cita que ya tiene.
11. **Dado** un estudiante con una cita programada en una fecha y hora, **Cuando** intenta reservar en
    otra especialidad un bloque de esa misma fecha y hora, **Entonces** se le impide y se le indica con
    qué cita se cruza.
12. **Dado** un bloque libre que empieza en menos de 24 horas, **Cuando** el estudiante lo elige,
    **Entonces** antes de confirmar se le advierte que cualquier cancelación o cambio posterior contará
    como tardío, y puede reservarlo.

---

### Historia de usuario 4 - Consultar "Mis Citas Médicas" (Prioridad: P2)

El estudiante revisa todas sus citas con indicadores, pestañas por estado, búsqueda y el reglamento
a la vista.
Trazabilidad: **RF12 / CU-08; RN02, RN03, RN06, RN09**.

**Por qué esta prioridad**: da seguimiento a lo reservado y es la puerta para cancelar y reprogramar.

**Prueba independiente**: entrar con un estudiante de demostración que tenga citas en varios estados
y comprobar indicadores, conteos, pestañas y búsqueda.

**Escenarios de aceptación**:

1. **Dado** un estudiante con citas, **Cuando** abre "Mis Citas", **Entonces** ve los indicadores
   Total registradas, Próxima activa, Atenciones del año y Faltas / Sanciones.
2. **Dado** la pantalla, **Cuando** se muestran las pestañas Todas, Programadas, Atendidas y
   Canceladas, **Entonces** cada una indica su conteo y al elegirla muestra solo las citas de ese
   estado.
3. **Dado** una pestaña activa, **Cuando** escribe parte del nombre de un médico o de una
   especialidad, **Entonces** ve solo las tarjetas coincidentes de esa pestaña.
4. **Dado** una tarjeta de cita, **Cuando** se muestra, **Entonces** contiene código, especialidad,
   estado, médico, consultorio, fecha, hora y motivo; las canceladas muestran además la fecha y el
   motivo de cancelación.
5. **Dado** una cita, **Cuando** pulsa "Ver detalle", **Entonces** ve todos sus datos, los cambios que
   tuvo y, si está programada y aún no empieza, las acciones de reprogramar (salvo penalidad activa),
   cancelar e imprimir el ticket.
6. **Dado** la pantalla, **Cuando** se carga, **Entonces** muestra el panel "Reglamento de Bienestar"
   y el aviso de urgencias sin cita.
7. **Dado** un estudiante sin citas o una búsqueda sin coincidencias, **Cuando** se muestra la lista,
   **Entonces** ve un mensaje que lo explica y, si no tiene citas, el acceso "Agendar Nueva Cita".
8. **Dado** un estudiante, **Cuando** intenta abrir una cita de otro estudiante, **Entonces** el
   sistema le niega el acceso.

---

### Historia de usuario 5 - Cancelar una cita programada (Prioridad: P2)

El estudiante cancela una cita indicando el motivo, y el bloque queda libre para otra persona.
Trazabilidad: **RF09 / CU-06; RN02, RN05**.

**Por qué esta prioridad**: libera cupos que hoy se pierden y reduce las inasistencias.

**Prueba independiente**: cancelar una cita con más de 24 horas de anticipación y otra con menos, y
comprobar el estado, la marca de tardía y la liberación del bloque.

**Escenarios de aceptación**:

1. **Dado** una cita Programada que empieza en 24 horas o más, **Cuando** el estudiante elige
   cancelar, escribe el motivo y confirma, **Entonces** la cita pasa a Cancelada y el bloque vuelve a
   estar Disponible.
2. **Dado** una cita Programada que empieza en menos de 24 horas, **Cuando** elige cancelar,
   **Entonces** antes de confirmar se le advierte que será una cancelación tardía; si confirma, la
   cita queda Cancelada y marcada como tardía.
3. **Dado** el diálogo de cancelación, **Cuando** confirma sin motivo, **Entonces** no se cancela y se
   indica que el motivo es obligatorio.
4. **Dado** el diálogo de cancelación, **Cuando** lo cierra sin confirmar, **Entonces** la cita no
   cambia.
5. **Dado** una cita atendida, cancelada, con inasistencia o cuya hora ya empezó, **Cuando** el
   estudiante la consulta, **Entonces** no puede cancelarla.
6. **Dado** un estudiante que ya hizo 2 o más cancelaciones en el ciclo, **Cuando** elige cancelar,
   **Entonces** ve un aviso de que alcanzó o superó el límite y puede confirmar igualmente.

---

### Historia de usuario 6 - Reprogramar una cita (Prioridad: P2)

El estudiante mueve una cita programada a otro bloque disponible sin perder su reserva en el intento.
Trazabilidad: **RF10 / CU-07; RN02, RN07, RN08**.

**Por qué esta prioridad**: evita cancelar y volver a reservar, y reduce cupos desperdiciados.

**Prueba independiente**: reprogramar una cita a otro bloque, comprobar que el anterior se libera, y
repetirlo hacia un bloque que otra sesión toma antes.

**Escenarios de aceptación**:

1. **Dado** una cita Programada que no ha empezado, **Cuando** el estudiante elige reprogramar,
   selecciona una fecha y un bloque disponibles de la misma especialidad y confirma, **Entonces** la
   cita conserva su código, pasa al nuevo horario, muestra la etiqueta "Reprogramada" y el bloque
   anterior vuelve a estar Disponible.
2. **Dado** una cita que empieza en menos de 24 horas, **Cuando** elige reprogramar, **Entonces** se
   le advierte antes de confirmar que contará como cambio tardío; si confirma, queda registrado.
3. **Dado** el nuevo bloque tomado por otra persona antes de confirmar, **Cuando** confirma,
   **Entonces** se le avisa, no se cambia nada y la cita original se mantiene.
4. **Dado** el diálogo de reprogramación, **Cuando** no ha elegido fecha y bloque, **Entonces** no
   puede confirmar.
5. **Dado** un estudiante con penalidad activa, **Cuando** intenta reprogramar, **Entonces** se le
   impide y ve el motivo y la fecha de fin; sí puede cancelar.
6. **Dado** un estudiante con una cita futura que recibe una penalidad, **Cuando** abre "Mis Citas",
   **Entonces** la cita sigue Programada, con su ticket y la opción de cancelar, y sin opción de
   reprogramar.

---

### Historia de usuario 7 - Cerrar bloques puntuales por feriados o ausencias (Prioridad: P2)

El administrador cierra bloques concretos (un bloque, parte de un día, el día de un médico o un
feriado para todos) sin rehacer la programación, y puede reabrirlos.
Trazabilidad: **RF21 / CU-15; RF09 / CU-06; RN08**.

**Por qué esta prioridad**: sin ello la disponibilidad publicada deja de ser real ante cualquier
imprevisto.

**Prueba independiente**: cerrar un bloque libre, un día completo y un feriado, verificar cómo los ve
un estudiante y reabrirlos.

**Escenarios de aceptación**:

1. **Dado** bloques libres de un médico, **Cuando** el administrador los cierra indicando el motivo,
   **Entonces** los estudiantes los ven como No disponible.
2. **Dado** una fecha feriada, **Cuando** el administrador la cierra para todos los médicos,
   **Entonces** ningún bloque de esa fecha puede reservarse, incluidos los que se generen después.
3. **Dado** un bloque cerrado que aún no ha empezado, **Cuando** el administrador lo reabre,
   **Entonces** vuelve a estar Disponible.
4. **Dado** una selección que incluye bloques con citas programadas, **Cuando** el administrador
   intenta cerrarlos, **Entonces** antes de confirmar ve las citas afectadas; si confirma, los bloques
   quedan cerrados y esas citas pasan a "Reprogramación requerida" con el motivo indicado; si no
   confirma, nada cambia.
5. **Dado** una cita en "Reprogramación requerida", **Cuando** el estudiante abre "Mis Citas",
   **Entonces** la ve destacada con el motivo de la DBU y las acciones de reprogramar y cancelar.
6. **Dado** esa cita, **Cuando** el estudiante la reprograma o la cancela, **Entonces** el cambio no se
   marca como tardío ni suma a su contador de cancelaciones.

---

### Historia de usuario 8 - Ver el resumen en el inicio del estudiante (Prioridad: P3)

Al ingresar, el estudiante ve de un vistazo su situación, su cita vigente y los accesos a lo que más
usa.
Trazabilidad: **RF08, RF12 / CU-04, CU-08; RN02, RN03**.

**Por qué esta prioridad**: mejora la experiencia, pero todas las tareas se pueden hacer desde las
otras pantallas.

**Prueba independiente**: entrar con un estudiante con cita vigente y con otro sin citas, y comparar
indicadores con "Mis Citas".

**Escenarios de aceptación**:

1. **Dado** un estudiante con sesión iniciada, **Cuando** llega al inicio, **Entonces** ve la
   bienvenida con su nombre, código y escuela profesional, y los indicadores Citas programadas, Citas
   atendidas, Cancelaciones y Penalidades.
2. **Dado** un estudiante con citas programadas futuras, **Cuando** ve el inicio, **Entonces** la
   tarjeta "Cita programada vigente" muestra la más próxima con especialidad, código, fecha, hora,
   médico, consultorio e indicaciones; sin citas, muestra un estado vacío con acceso a agendar.
3. **Dado** el inicio, **Cuando** usa las acciones rápidas, **Entonces** llega a agendar, consultar
   horarios o historial de citas; historial clínico y recetas aparecen como "Próximamente".
4. **Dado** el inicio, **Cuando** revisa las especialidades disponibles, **Entonces** ve cada una con
   sus días y horario de atención, y el Tópico de Urgencias destacado como 24 horas sin cita.
5. **Dado** el inicio, **Cuando** se carga, **Entonces** muestra la normativa de cancelación.
6. **Dado** un estudiante con penalidad activa, **Cuando** ve el inicio, **Entonces** se le informa el
   motivo y la fecha de fin de la suspensión.

---

### Casos límite (Edge Cases)

- Cita que empieza exactamente en 24 horas: no es tardía; con un segundo menos, sí.
- La hora de inicio del bloque llega mientras el estudiante completa el asistente: la reserva se
  rechaza y se le pide elegir otro bloque.
- Doble pulsación en "Confirmar" o reintento tras un corte de conexión: se registra una sola cita.
- Falla la conexión al confirmar, cancelar o reprogramar: se muestra el error, se conservan los datos
  y se puede reintentar.
- La penalidad se activa mientras el estudiante está en el asistente: la confirmación se rechaza.
- El administrador cierra el bloque mientras el estudiante lo tiene seleccionado: la confirmación se
  rechaza con aviso.
- Se cancela o reprograma una cita cuyo bloque fue cerrado: el bloque no vuelve a ofrecerse.
- Cambiar la especialidad en el asistente: se descartan médico, fecha y bloque, y se conserva el
  motivo.
- Cita Programada cuya hora ya pasó y nadie registró el resultado: sigue como Programada con el aviso
  "Pendiente de registro", no cuenta como próxima y no admite cancelar ni reprogramar.
- Médico suspendido o desactivado: sus bloques dejan de ofrecerse y sus citas futuras quedan en
  "Reprogramación requerida" (FR-012). Reactivarlo vuelve a ofrecer los bloques libres, pero no
  restaura las citas.
- Cita en "Reprogramación requerida" que el estudiante no atiende: se mantiene así, aun pasado su
  horario original, hasta que la reprograme o cancele.
- Estudiante con penalidad activa y una cita en "Reprogramación requerida": no puede reprogramarla;
  sí cancelarla.
- Cambio de especialidad de un médico con horarios o citas futuras: el administrador ve las citas
  afectadas y confirma; las citas pasadas conservan la especialidad con la que se atendieron.
- El mismo estudiante intenta desde dos sesiones, a la vez, reservar dos bloques que incumplen RN07:
  solo se registra una cita.
- Una cita Programada cuya hora ya empezó no cuenta como activa y no impide una nueva reserva en su
  especialidad.
- Un bloque liberado a última hora puede reservarse mientras no haya empezado, con la advertencia de
  FR-018.
- Dos administradores modifican a la vez la agenda de un médico: la segunda operación no puede crear
  cruces y avisa que los datos cambiaron.
- Pantalla de 375 px: la cuadrícula, el resumen y las tarjetas se reordenan sin desbordar la página.

## Requisitos (Requirements) *(obligatorio)*

### Requisitos funcionales (Functional Requirements)

**Agenda de atención (CU-15)**

- **FR-001** (RF21 / CU-15): Solo el administrador DEBE poder gestionar los horarios, en una sección
  "Gestión de Horarios de Atención" de la página "Panel Administrativo", con enlace directo propio.
- **FR-002** (RF21 / CU-15): El administrador DEBE poder definir para cada médico activo: días de la
  semana, turno (mañana o tarde), hora de inicio, hora de fin, consultorio y periodo de vigencia
  (desde hoy o una fecha posterior, hasta un máximo de 6 meses de duración). El consultorio se elige
  de una lista fija precargada con el sistema; esta feature no ofrece pantalla para editarla y no
  admite texto libre.
- **FR-003** (RF21 / CU-15; RN01): El sistema DEBE generar a partir de cada programación bloques
  consecutivos de 30 minutos y rechazar rangos que no se compongan de bloques completos, que empiecen
  fuera de las horas en punto o y media, o que excedan los días y el horario de su especialidad
  (`requisitos.md` §8). Al guardar se generan los bloques de las próximas 4 semanas (28 días contando
  hoy) que caigan en la vigencia, y la ventana DEBE extenderse automáticamente cada día.
- **FR-004** (RF21 / CU-15): El turno mañana comprende rangos que terminan como máximo a las 13:00 y
  el turno tarde rangos que empiezan desde las 13:00.
- **FR-005** (RF21 / CU-15): El sistema DEBE impedir cruces: dos bloques superpuestos del mismo médico
  o del mismo consultorio en la misma fecha. El mensaje DEBE identificar la programación en conflicto.
- **FR-006** (RF21 / CU-15): El administrador DEBE poder consultar la agenda por médico y semana,
  viendo el estado de cada bloque, y modificar o dar de baja una programación; los cambios solo
  afectan bloques futuros. Los médicos suspendidos o inactivos que aún tengan programaciones vigentes
  DEBEN seguir apareciendo, marcados como no activos, solo para consultarlas y darlas de baja, de modo
  que su consultorio pueda liberarse.
- **FR-007** (RF21 / CU-15): El administrador DEBE poder cerrar un bloque, un rango de un día, el día
  completo de un médico o una fecha para todos los médicos (feriado), con motivo obligatorio, y
  reabrir bloques cerrados que no hayan empezado.

**Disponibilidad (CU-04)**

- **FR-008** (RF08 / CU-04): "Horarios Disponibles" DEBE permitir elegir especialidad con cita y
  médico, y mostrar la tarjeta del médico (nombre, especialidad, número de colegiatura, turnos y
  lugar de atención) y la modalidad presencial como dato fijo.
- **FR-009** (RF08 / CU-04): DEBE mostrar las tarjetas "Disponibles" (bloques libres aún no iniciados)
  y "Ocupados" (bloques con cita) del mes mostrado para la selección, y un calendario semanal
  navegable de lunes a sábado con los cupos libres por día, distinguiendo "Agotado" y días sin
  atención.
- **FR-010** (RF08 / CU-04; RN01): DEBE mostrar los bloques del día por turno con la leyenda
  Disponible / Seleccionado / Ocupado / No disponible, distinguibles por texto o ícono además del
  color.
- **FR-011** (RF08 / CU-04): Sin programación para la selección, DEBE mostrar "No hay horarios
  disponibles". La disponibilidad mostrada DEBE reflejar las reservas, cancelaciones y cierres
  vigentes al momento de consultarla.
- **FR-012** (RF21 / CU-15; RF10 / CU-07): Cuando un cierre, un cambio o baja de programación, o la
  suspensión o desactivación de un médico afecte citas programadas que no hayan empezado (ampliado por
  FR-007 de la feature 003: también las que tienen llegada registrada), el sistema
  DEBE mostrar al administrador las citas afectadas y pedir confirmación. Al confirmar, la operación y
  el cambio de estado DEBEN aplicarse como un todo: cada cita pasa a "Reprogramación requerida" con el
  motivo indicado (obligatorio y visible para el estudiante). Lo mismo aplica al cambiar la
  especialidad de un médico: además, sus programaciones se dan de baja y sus bloques futuros dejan de
  ofrecerse; los horarios en la nueva especialidad se definen de nuevo.
- **FR-012a** (RF09, RF10 / CU-06, CU-07; RN02, RN05, RN07, RN08): Una cita en "Reprogramación
  requerida" no ocupa ningún bloque. El estudiante DEBE poder reprogramarla en un bloque disponible de
  su especialidad (vuelve a Programada con la etiqueta "Reprogramada") o cancelarla con motivo;
  ninguna de las dos acciones se marca como tardía ni cuenta para RN05. Cuenta como la cita activa de
  su especialidad (FR-019), no cuenta para cruces de horario ni como "Próxima activa" y no ofrece
  ticket. La penalidad activa impide reprogramarla (FR-022).
- **FR-013** (RF08 / CU-04): El Tópico de Urgencias DEBE mostrarse como información (24 horas, todos
  los días, sin cita) y NO DEBE admitir programación de bloques ni reservas.

**Reserva (CU-05)**

- **FR-014** (RF07 / CU-05; RNF01): La reserva DEBE realizarse en un asistente de 3 pasos
  (Especialidad & Médico → Fecha & Horario → Confirmación & Ticket) que indique el paso actual y los
  completados, y permita retroceder sin perder lo elegido ni lo escrito.
- **FR-015** (RF07 / CU-05): El panel "Resumen de Cita Médica" DEBE mostrar estudiante (nombre, código
  y escuela), especialidad, profesional, fecha, horario y consultorio, y ofrecer el motivo de consulta
  (opcional, máximo 300 caracteres), la aceptación del reglamento, "Confirmar Cita Médica" y "Limpiar
  Selección".
- **FR-016** (RF07 / CU-05; RN02, RN03, RN04, RN06): La aceptación del reglamento es obligatoria y su
  texto DEBE describir las reglas vigentes: cancelación o reprogramación con al menos 24 horas, 2
  inasistencias injustificadas suspenden la reserva por 30 días calendario y tolerancia de 10 minutos.
  Se registra cuándo se aceptó.
- **FR-017** (RF07 / CU-05; RN08): El sistema DEBE garantizar que un bloque tenga como máximo una cita
  activa, incluso ante intentos simultáneos; a quien no la obtiene se le impide la reserva y se le
  avisa, conservando el resto de su selección.
- **FR-018** (RF07 / CU-05): Solo DEBEN poder reservarse bloques disponibles cuya hora de inicio no
  haya llegado, de especialidades con cita y médicos activos. No hay anticipación mínima; si faltan
  menos de 24 horas, el sistema DEBE advertir antes de confirmar (al reservar o reprogramar) que
  cualquier cancelación o cambio posterior contará como tardío.
- **FR-019** (RF07 / CU-05; RN07): Al reservar y reprogramar, el sistema DEBE impedir que un
  estudiante tenga dos citas programadas que se crucen en fecha y hora, o más de una cita activa
  (Programada cuya hora no ha empezado, o en "Reprogramación requerida") por especialidad, incluso ante
  intentos simultáneos. Al
  reprogramar, la propia cita no cuenta. Cuando se incumpla, DEBE explicar qué cita lo impide.
- **FR-020** (RF07 / CU-05): Cada cita DEBE recibir un código único `C-AAAA-NNNNN` (año de registro y
  correlativo) que no se reutiliza ni cambia al reprogramar.
- **FR-021** (RF07 / CU-05; RN06, RN11): Tras confirmar, y desde el detalle de una cita programada, el
  sistema DEBE ofrecer un ticket imprimible, que pueda guardarse como documento, con código,
  estudiante, especialidad, médico, fecha, hora, consultorio, tolerancia de 10 minutos, obligación de
  portar carné universitario y DNI, y la indicación de atención gratuita.
- **FR-022** (RF15 / CU-05; RN03): Un estudiante con penalidad Activa cuyo periodo esté vigente NO
  DEBE poder reservar ni reprogramar en ninguna especialidad, y DEBE ver el motivo y la fecha de fin.
  Puede consultar disponibilidad e historial y cancelar. Las citas que ya tenía programadas se
  conservan: puede asistir a ellas o cancelarlas, y la penalidad no las cancela. Esta feature no crea,
  edita ni revoca penalidades.

**Cancelación (CU-06)**

- **FR-023** (RF09 / CU-06): El estudiante DEBE poder cancelar sus citas programadas que no hayan
  empezado, con motivo obligatorio (5 a 300 caracteres) y confirmación explícita.
- **FR-024** (RF09 / CU-06; RN02): Si faltan menos de 24 horas para el inicio, el sistema DEBE
  advertirlo antes de confirmar y registrar la cancelación como tardía.
- **FR-025** (RF09 / CU-06; RN08): Al cancelar, el bloque DEBE volver a estar disponible, salvo que
  haya sido cerrado o ya haya empezado. La cita se conserva con fecha, motivo y autor de la
  cancelación; nunca se elimina.
- **FR-026** (RF09 / CU-06; RN05): El límite de 2 cancelaciones por ciclo académico es informativo. El
  sistema DEBE contar las cancelaciones hechas por el estudiante en el ciclo en curso (no las de la
  DBU ni las reprogramaciones), mostrar el contador y avisar al cancelar cuando ya tenga 2 o más. NO
  DEBE impedir cancelar, reservar ni reprogramar por este motivo.

**Reprogramación (CU-07)**

- **FR-027** (RF10 / CU-07): El estudiante DEBE poder reprogramar una cita programada que no haya
  empezado eligiendo fecha y bloque disponibles de la misma especialidad (puede ser con otro médico de
  ella). Cambiar de especialidad exige cancelar y reservar de nuevo.
- **FR-028** (RF10 / CU-07; RN02): Con menos de 24 horas respecto del horario actual, el sistema DEBE
  advertirlo antes de confirmar y registrar el cambio como tardío.
- **FR-029** (RF10 / CU-07; RN08): La reprogramación DEBE ser todo o nada: se toma el bloque nuevo y
  se libera el anterior, o no cambia nada.
- **FR-030** (RF10 / CU-07): La cita DEBE conservar su código, quedar en estado Programada con la
  etiqueta "Reprogramada" y guardar el horario anterior, el nuevo, la fecha del cambio y su autor.

**Historial de citas (CU-08)**

- **FR-031** (RF12 / CU-08): "Mis Citas Médicas" DEBE mostrar: Total registradas (todas las del
  estudiante), Próxima activa (citas en estado Programada futuras, con la fecha de la más cercana),
  Atenciones
  del año (atendidas en el año calendario en curso) y Faltas / Sanciones (inasistencias, indicando si
  hay una sanción activa).
- **FR-032** (RF12 / CU-08): DEBE ofrecer las pestañas Todas, Programadas, Atendidas y Canceladas con
  conteo, y búsqueda por médico o especialidad sin distinguir mayúsculas ni tildes. Las inasistencias
  aparecen en "Todas" con su propio estado. Las citas en "Reprogramación requerida" aparecen en
  "Programadas" (y suman a su conteo) con su propio estado.
- **FR-033** (RF12 / CU-08): Las tarjetas DEBEN mostrarse primero las de "Reprogramación requerida",
  luego las próximas (la más cercana
  arriba) y luego las demás (la más reciente arriba), de 10 en 10, con los datos de la historia 4, las
  acciones que correspondan a su estado y "Ver detalle".
- **FR-034** (RF12 / CU-08; RN02, RN03, RN06, RN09): DEBE mostrar el panel "Reglamento de Bienestar"
  (tolerancia de 10 minutos, cancelación oportuna, sanción por inasistencia de 30 días y
  justificación documentada en máximo 48 horas), el acceso "Agendar Nueva Cita" y el aviso de
  urgencias sin cita.

**Inicio del estudiante**

- **FR-035** (RF08, RF12 / CU-04, CU-08): El inicio del estudiante DEBE reemplazar al de la feature
  001 y mostrar: bienvenida (nombre, código y escuela), los indicadores Citas programadas, Citas
  atendidas y Cancelaciones (frente al límite de 2, FR-026) del ciclo académico en curso y
  Penalidades activas, la cita vigente, las acciones rápidas, las especialidades con sus días y
  horarios, y la normativa de cancelación. Si tiene citas en "Reprogramación requerida", DEBE
  avisarlo de forma destacada con acceso a reprogramarlas.
- **FR-036** (RF07, RF08, RF12 / CU-04, CU-05, CU-08): Las opciones de menú "Mis Citas" y "Horarios
  Disponibles" DEBEN quedar habilitadas; las de features posteriores siguen como "Próximamente".

**Permisos, privacidad y registro**

- **FR-037** (RF03 / CU-03; RNF04, RNF05): El sistema DEBE aplicar en cada operación esta matriz de
  acceso:

  | Operación | Estudiante | Médico | Administrador |
  |---|---|---|---|
  | Consultar disponibilidad (sin identidades) | Sí | No en esta feature | Sí |
  | Reservar, cancelar y reprogramar | Solo sus citas | No | Solo marcar reprogramación requerida (FR-012) |
  | Ver detalle y motivo de consulta de una cita | Solo sus citas | No en esta feature | No |
  | Ver quién ocupa un bloque (nombre, código y código de cita) | No | No en esta feature | Sí |
  | Gestionar horarios y cierres | No | No | Sí |

- **FR-038** (RF07, RF09, RF10, RF21 / CU-05, CU-06, CU-07, CU-15): Cada reserva, cancelación,
  reprogramación, cambio de programación, cierre y reapertura DEBE quedar registrada con fecha, hora y
  autor.
- **FR-039** (RF07–RF10, RF12 / CU-04–CU-08): Todas las reglas de plazo y fechas DEBEN evaluarse con la
  hora oficial del Perú (Lima), no con la del dispositivo del usuario.

**Datos de demostración**

- **FR-040** (RF21 / CU-15; `requisitos.md` §8, RNF05): La lista de consultorios DEBE estar disponible
  en todos los entornos. Además, los entornos local y de demostración DEBEN cargar datos ficticios: agenda de las semanas próximas para cada médico según los días y horarios de
  las especialidades, citas en los estados Programada, Atendida, Cancelada e Inasistencia, algún
  bloque cerrado y un estudiante con penalidad activa.

### Entidades clave (Key Entities)

- **HorarioAtencion**: plantilla semanal de un médico: días de la semana, turno, hora de inicio y fin,
  consultorio, vigencia y estado. Origina bloques.
- **BloqueHorario**: franja de 30 minutos de un médico en una fecha, con consultorio y estado
  (disponible, ocupado o cerrado con motivo). Tiene como máximo una cita activa.
- **Consultorio**: lugar de atención de una lista fija: nombre único y ubicación. Se usa en las
  programaciones, los bloques y la validación de cruces.
- **CierreHorario**: cierre de bloques o feriado: alcance, fechas, motivo y autor.
- **CitaMedica**: reserva de un estudiante sobre un bloque. Atributos: código, especialidad, médico,
  fecha de registro, estado (Programada, Atendida, Cancelada, Inasistencia, Reprogramación requerida),
  motivo de consulta, aceptación del reglamento, motivo de la DBU para pedir reprogramación, datos de
  cancelación (fecha, motivo, autor, tardía) y marca de reprogramada.
- **HistorialCambioCita**: entrada del historial de una cita: tipo, fecha, autor, horario anterior y nuevo, y
  si fue tardío.
- **Especialidad** y **Medico**: definidos en la feature 001; la especialidad aporta días, horario y
  si admite cita.
- **Penalidad**: restricción de un estudiante: motivo, estado (Activa, Cumplida, Revocada), fecha de
  inicio y de fin. Aquí solo se consulta; su gestión es de la feature 004.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: Un estudiante reserva una cita en 3 pasos y en menos de 2 minutos desde que abre
  "Horarios Disponibles".
- **SC-002**: Al menos el 90 % de los estudiantes de una prueba de usuario completan su primera
  reserva sin ayuda.
- **SC-003**: Ante 50 intentos simultáneos sobre el mismo bloque, se registra exactamente una cita y
  los otros 49 reciben el aviso de horario ya reservado.
- **SC-004**: En el 100 % de las pruebas no es posible crear programaciones que se crucen por médico o
  por consultorio.
- **SC-005**: Un administrador define la agenda semanal de un médico en menos de 3 minutos y cierra un
  feriado para todos en menos de 1 minuto.
- **SC-006**: El 100 % de las cancelaciones y reprogramaciones quedan correctamente clasificadas como
  oportunas o tardías, incluido el límite exacto de 24 horas.
- **SC-007**: Un bloque cancelado o liberado aparece disponible para otro estudiante en su siguiente
  consulta.
- **SC-008**: El 100 % de las reservas y reprogramaciones intentadas con penalidad activa se rechazan.
- **SC-009**: El 100 % de los intentos de ver o modificar citas ajenas, o la agenda sin el rol
  requerido, devuelven acceso denegado.
- **SC-010**: La disponibilidad de una semana y la lista de citas se muestran en menos de 2,5
  segundos en una conexión móvil 4G.
- **SC-011**: Las pantallas de inicio, horarios y reserva, mis citas y gestión de horarios se usan de
  375 px a 1440 px sin desplazamiento horizontal de la página.
- **SC-012**: Reservar, cancelar y reprogramar se completan solo con el teclado, con foco visible y
  sin incumplimientos de contraste ni de etiquetas según WCAG 2.1 AA.

## Supuestos (Assumptions)

**Dependencias**

- La feature 001 aporta acceso, roles, estructura común, médicos, estudiantes y especialidades.
- La gestión de penalidades e inasistencias automáticas (CU-10) y las notificaciones (CU-11, RF13) son
  de la feature 004. Aquí no se envían correos ni recordatorios, y la pantalla de éxito no afirma
  haberlos enviado.
- Marcar una cita como Atendida o Inasistencia corresponde a CU-09 y CU-12; aquí esos estados solo se
  muestran (con datos de demostración).

**Decisiones por defecto**

- RN04: la suspensión dura **30 días calendario** (confirmado en Clarificaciones). La feature 004 la
  aplica al crear penalidades; aquí figura en los textos del reglamento y se respeta la fecha de fin
  de cada penalidad.
- "Ciclo académico": semestre I de enero a julio y semestre II de agosto a diciembre.
- Los cambios tardíos (cancelación o reprogramación) se permiten con advertencia y quedan
  registrados; esta feature no genera sanciones por ellos.
- Se puede reservar hasta donde llega la agenda publicada: 4 semanas (FR-003). Las tarjetas del mes
  cuentan solo los bloques ya publicados.
- Los días y horarios de cada especialidad (`requisitos.md` §8) limitan la programación de sus
  médicos.
- CU-04 también nombra al médico como actor; su vista de agenda se entrega con CU-09 (portal médico).
- No existe un prototipo para la gestión de horarios (CU-15): sigue la guía `diseno-ui.md` y el estilo
  del panel administrativo.

**Diferencias deliberadas con los prototipos** (sin respaldo en un RF o contradictorios)

- No se incluyen: código QR o "pase digital", "Avisos y Comunicados", "Descargar Reglamento PDF",
  botón "Historial Anual", lista de espera, insignia "Colegiatura Habilitada", RNE, fotografías (se
  usan iniciales), datos de matrícula (ciclo del alumno, vigencia del carné) ni el conmutador de rol.
- El estado "Pre-agendado" del prototipo se muestra como "Programada", y los códigos por especialidad
  (p. ej. `OD-2025-334`) se unifican en `C-AAAA-NNNNN`.
- Los anexos telefónicos y la ubicación de urgencias difieren entre pantallas; no se muestra anexo
  hasta que la DBU lo confirme.
- Los nombres y datos personales de los prototipos no se reutilizan (Ley 29733).
