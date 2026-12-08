# Especificación de feature: Atención médica, historial clínico y recetas digitales

**Rama de la feature**: `003-clinical-records-prescriptions`

**Creada**: 2026-12-07

**Estado**: Aprobada (analistas, 2026-12-08)

**Entrada**: Feature 003 del "Sistema Web de Gestión de Citas de Bienestar Universitario UNSCH".
Fuente de verdad: `docs/contexto/requisitos.md` (casos de uso, reglas de negocio y modelo de dominio)
y las pantallas `docs/contexto/ui/06-portal-medico.png` y `04-historial-clinico-recetas.png`.
Casos de uso: CU-09, CU-12, CU-13, CU-14 y CU-17 (RF11, RF14, RF16–RF20, RF23).

**Qué y por qué**: el médico necesita ver su agenda, registrar cada atención de forma estructurada y
consultar los antecedentes del estudiante; el estudiante necesita ver su historial y sus recetas sin
papeles. Hoy la información clínica se pierde o queda dispersa en fichas en papel.

## Clarificaciones (Clarifications)

### Sesión 2026-12-07

- P: ¿Qué médicos pueden abrir el historial clínico de un estudiante? → R: Solo sus médicos
  tratantes: el que ya registró una consulta del estudiante o tiene una cita con él ese día; ven el
  historial completo, de todas las especialidades (FR-028, FR-033). Ampliada después (ver más abajo);
  "médico tratante" es el médico de quien el estudiante es paciente según FR-028.
- P: ¿Puede el médico deshacer una inasistencia que marcó por error? → R: Sí, el mismo médico y
  solo el mismo día de la cita (hora de Lima); queda registrado quién la deshizo y cuándo, y la cita
  vuelve a Programada (FR-005). Revisada después: el plazo es el día en que se marcó (ver más abajo).
- P: ¿Qué partes de cada consulta ve el estudiante en su historial? → R: Todas: constantes vitales,
  motivo y síntomas, examen físico, diagnósticos, tratamiento, indicaciones, receta, descanso y
  adendas (FR-030).
- P: Si el médico atendió pero no registró nada ese día, ¿puede registrarlo después? → R: Sí, el
  mismo médico, hasta 3 días calendario después de la cita, como "registro tardío" con la fecha real
  de registro (FR-003a).
- P: Si el médico guardó la consulta y olvidó recetar, ¿puede emitir una receta después? → R: Sí, el
  mismo médico, hasta 3 días calendario después de la atención: receta complementaria con su propio
  código, vinculada a la consulta y registrada como adenda (FR-022a). Revisada después: el plazo corre
  desde el día en que se guardó la consulta (ver más abajo).

Decisiones aprobadas tras la revisión del checklist `checklists/clinical-privacy.md`:

- P: ¿El médico que registra tarde puede ver el historial? → R: Sí; también es su paciente quien tiene
  con él una cita con llegada registrada o aún dentro del plazo de registro tardío (FR-028).
- P: ¿Se puede deshacer una llegada marcada por error? → R: Sí, el mismo médico el mismo día en que la
  marcó, mientras no haya consulta guardada (FR-005a).
- P: ¿Y una inasistencia marcada días después de la cita? → R: Se puede deshacer el mismo día en que se
  marcó (FR-005).
- P: ¿Qué pasa si se suspende al médico con el estudiante ya en espera? → R: La cita pasa a
  "Reprogramación requerida", se borra la llegada y no cuenta contra el estudiante (FR-007).
- P: ¿Desde cuándo corre el plazo de la receta complementaria? → R: Desde el día en que se guardó la
  consulta (FR-022a).
- P: ¿Se puede anular una receta con error? → R: Sí, su médico, con motivo, dentro de 3 días; queda
  visible como "ANULADA" (FR-022b).
- P: ¿La constancia de descanso muestra el diagnóstico? → R: No (FR-023a).
- P: ¿Qué pasa con una llegada sin consulta guardada pasados 3 días? → R: Se puede guardar, como
  registro tardío, y queda señalada en la lista de espera (FR-003a, FR-006).
- P: ¿Qué límites tienen la duración del tratamiento y los textos de antecedentes? → R: Duración de 1 a
  365 días, opcional; alergias hasta 500 caracteres; notas de riesgo y de vacunación hasta 200
  (FR-013, FR-025).
- P: En un registro tardío, ¿cuál es la fecha de atención? → R: La de la cita, que además ordena el
  historial; la fecha de registro se muestra aparte (FR-027, FR-036).

### Sesión 2026-12-08

Decisiones aprobadas tras `/speckit.analyze`:

- P: Si se retira la llegada y el estudiante ya tiene otra cita activa de la especialidad, ¿qué pasa?
  → R: La cita en espera se cancela con el motivo, sin contar contra el estudiante (FR-007).
- P: ¿Puede borrarse un borrador, si la feature 001 prohíbe eliminar datos? → R: Sí; el borrador no es
  un registro del sistema y es la única excepción (FR-016).
- P: ¿El administrador ve datos clínicos, como permitiría RNF05? → R: No (FR-033).
- P: ¿Se avisa aquí del vencimiento próximo de un medicamento (RN12)? → R: No; es de la feature 004.

Decisiones tomadas al aprobar la spec:

- P: ¿Cuándo es "registro tardío"? → R: Toda consulta guardada después del día de la cita (FR-003a).
- P: ¿Se otorga descanso médico en un registro tardío? → R: Sí; certifica las 24 horas desde la hora de
  la cita, aunque ya hayan pasado (FR-023a).

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia de usuario 1 - Ver la agenda y registrar la llegada o la inasistencia (Prioridad: P1)

El médico abre "Agenda de Citas" y ve sus citas del día o de la semana. Cuando el estudiante llega,
marca su asistencia y el estudiante pasa a la lista "Pacientes en espera". Si no llega, pasados 10
minutos de la hora de inicio puede marcar la inasistencia.

**Por qué esta prioridad**: es la puerta de entrada de toda atención: sin agenda ni lista de espera
no hay a quién atender, y registra el resultado de las citas que hoy quedan "Pendientes de registro".

**Prueba independiente**: con un médico de demostración que tenga citas hoy, marcar la llegada de un
estudiante, verlo en "Pacientes en espera" y marcar la inasistencia de otro pasados los 10 minutos.

**Escenarios de aceptación**:

1. **Dado** un médico con citas en la semana, **Cuando** abre "Agenda de Citas", **Entonces** ve el
   día actual con sus bloques en orden horario: hora, estado del bloque (libre, con cita o cerrado),
   y para cada cita el código, el nombre y código del estudiante, el estado y el motivo de consulta.
2. **Dado** la vista del día, **Cuando** cambia a la vista semanal o navega a otro día o semana,
   **Entonces** ve de lunes a sábado el número de citas de cada día y puede abrir cualquiera de ellos.
3. **Dado** una cita Programada de hoy, **Cuando** el médico marca "Llegó", **Entonces** se registra la
   hora de llegada, la cita sigue Programada y el estudiante aparece en "Pacientes en espera".
4. **Dado** una cita Programada cuya hora de inicio pasó hace menos de 10 minutos, **Cuando** el médico
   intenta marcar la inasistencia, **Entonces** el sistema lo impide y le indica desde qué hora podrá
   hacerlo (RN06).
5. **Dado** una cita Programada cuya hora de inicio pasó hace 10 minutos o más y sin llegada
   registrada, **Cuando** el médico marca la inasistencia y confirma, **Entonces** la cita pasa a
   Inasistencia, el bloque no se libera y el estudiante la ve así en "Mis Citas".
6. **Dado** una inasistencia que el médico marcó hoy, **Cuando** la deshace, **Entonces** la cita vuelve
   a Programada y queda registrado quién la deshizo y cuándo; al día siguiente la opción ya no está.
7. **Dado** una llegada que el médico marcó hoy por error y sin consulta guardada, **Cuando** la deshace,
   **Entonces** el estudiante sale de "Pacientes en espera", el borrador se conserva y queda registrado.
8. **Dado** una cita de otro médico, una cita Cancelada o en "Reprogramación requerida", **Cuando** se
   intenta marcar llegada o inasistencia, **Entonces** el sistema lo rechaza.

---

### Historia de usuario 2 - Registrar la atención en la ficha clínica (Prioridad: P1)

Desde "Pacientes en espera", el médico abre la ficha del estudiante y completa las seis secciones
numeradas. El borrador se guarda solo mientras escribe. Al pulsar "Guardar Consulta", la consulta
queda almacenada, la cita pasa a Atendida y el paciente sale de la lista.

**Por qué esta prioridad**: es el registro clínico que el sistema debe almacenar (RF16, RF17) y el que
alimenta el historial del estudiante.

**Prueba independiente**: atender a un estudiante en espera, intentar guardar sin síntomas, completar
la ficha, guardar y comprobar que la cita figura como Atendida y la consulta aparece en su historial.

**Escenarios de aceptación**:

1. **Dado** un estudiante en "Pacientes en espera", **Cuando** el médico pulsa "Atender", **Entonces**
   se abre la ficha con: encabezado (médico, especialidad, número de colegiatura, hora de la cita),
   tarjeta del estudiante (nombre, código, escuela, N° de historia) y las secciones 1 Datos del
   estudiante y constantes vitales, 2 Motivo de consulta y síntomas, 3 Examen físico, 4 Diagnóstico
   (CIE-10), 5 Tratamiento y receta, 6 Observaciones, recomendaciones y descanso médico.
2. **Dado** la sección 2, **Cuando** la ficha se abre, **Entonces** el motivo que el estudiante
   escribió al reservar aparece como dato de referencia.
3. **Dado** la sección 4, **Cuando** el médico escribe parte de un código o de una descripción,
   **Entonces** ve los diagnósticos CIE-10 del catálogo que coinciden (sin distinguir mayúsculas ni
   tildes) y elige el principal y, si quiere, un secundario, cada uno como presuntivo o definitivo.
4. **Dado** una ficha sin síntomas o sin observaciones, **Cuando** pulsa "Guardar Consulta",
   **Entonces** no se guarda, aparece "Faltan completar síntomas u observaciones" y el foco va al
   primer campo pendiente.
5. **Dado** una ficha en edición con conexión, **Cuando** el médico deja de escribir o cierra la pestaña,
   **Entonces** el borrador se conserva y, al volver a abrir la ficha (incluso desde otro equipo), se
   recupera con la indicación de cuándo se guardó. Sin conexión, el texto sigue en pantalla con el
   aviso de que no está guardado.
6. **Dado** una ficha completa, **Cuando** pulsa "Guardar Consulta", **Entonces** la consulta queda
   registrada con sus fechas de atención y de registro y su médico; la cita pasa a Atendida; el estudiante sale de "Pacientes en
   espera"; y la atención aparece en su historial clínico.
7. **Dado** la sección 6 con "Descanso médico (24 h)" marcado, **Cuando** se guarda la consulta,
   **Entonces** se emite una constancia imprimible, sin diagnóstico, de 24 horas desde la hora de la
   cita.
8. **Dado** una consulta ya guardada, **Cuando** el médico o cualquier otro usuario intenta modificarla
   o borrarla, **Entonces** el sistema lo impide; solo se admiten adendas (historia 6).

---

### Historia de usuario 3 - Emitir una receta digital (Prioridad: P2)

En la sección 5 de la ficha, el médico agrega medicamentos del catálogo de la farmacia universitaria
con su dosis, frecuencia, duración y cantidad. Al guardar la consulta, la receta recibe un código y
puede imprimirse.

**Por qué esta prioridad**: elimina la receta en papel (RF23), pero una atención es válida aunque no
lleve receta.

**Prueba independiente**: atender a un estudiante agregando dos medicamentos, uno con stock por
debajo del mínimo, guardar y abrir la receta imprimible con su código.

**Escenarios de aceptación**:

1. **Dado** la sección 5, **Cuando** el médico busca un medicamento, **Entonces** solo puede elegir
   medicamentos del catálogo, que se muestran con nombre y presentación.
2. **Dado** un medicamento elegido, **Cuando** falta la dosis, la frecuencia, la duración o una
   cantidad entera mayor que cero, **Entonces** la consulta no se guarda y se señala el dato que falta
   en ese ítem.
3. **Dado** un medicamento con stock por debajo del mínimo, **Cuando** el médico lo agrega,
   **Entonces** ve un aviso informativo y puede recetarlo igual; uno vencido no puede agregarse.
4. **Dado** una ficha con al menos un ítem de receta, **Cuando** se guarda la consulta, **Entonces** se
   emite una receta con código único (p. ej. `R-2026-00045`), fecha de emisión, estudiante, médico con
   su colegiatura, diagnóstico principal e ítems, y una vista imprimible.
5. **Dado** una ficha sin ítems, **Cuando** se guarda la consulta, **Entonces** no se emite receta y la
   atención queda registrada igual.
6. **Dado** una consulta propia dentro de los 3 días calendario siguientes al día en que se guardó,
   **Cuando** el médico emite una receta complementaria, **Entonces** recibe su propio código, queda vinculada a la consulta con una
   adenda automática y el estudiante la ve en "Recetas y Farmacia"; pasado ese plazo la opción no está.
7. **Dado** una receta propia con un error, **Cuando** el médico la anula con un motivo dentro del plazo,
   **Entonces** queda visible como "ANULADA", su vista impresa lo indica y se agrega una adenda.

---

### Historia de usuario 4 - Consultar mi historial clínico y mis recetas (Prioridad: P2)

El estudiante entra a "Historial Clínico" o "Recetas Médicas" y ve su expediente: tarjeta con N° de
historia y antecedentes, sus atenciones en acordeón y la pestaña "Recetas y Farmacia".

**Por qué esta prioridad**: entrega al estudiante su información sin papeles, pero depende de que
existan atenciones registradas.

**Prueba independiente**: con un estudiante de demostración con tres atenciones (una con receta y
otra con descanso médico), revisar ambas pestañas, desplegar una atención e imprimir la receta.

**Escenarios de aceptación**:

1. **Dado** un estudiante autenticado, **Cuando** abre "Historial Clínico", **Entonces** ve la tarjeta
   con su nombre, escuela, N° de historia (`HC-AAAA-NNNN`), grupo sanguíneo, alergias, riesgo clínico y
   vacunación, y las pestañas "Historial de Consultas" y "Recetas y Farmacia" con su conteo.
2. **Dado** la pestaña "Historial de Consultas", **Cuando** se muestra, **Entonces** ve sus atenciones
   de la más reciente a la más antigua: especialidad, código de cita, médico y colegiatura, fecha y
   hora, y marcas como "Descanso médico otorgado"; al desplegar una ve constantes vitales, motivo y
   anamnesis, examen físico, diagnósticos con su código CIE-10 y tipo, tratamiento, indicaciones,
   receta, descanso médico y adendas.
3. **Dado** la pestaña "Recetas y Farmacia", **Cuando** se muestra, **Entonces** ve sus recetas de la
   más reciente a la más antigua con código, fecha, médico e ítems, y puede abrir la vista imprimible.
4. **Dado** una atención con descanso médico, **Cuando** lo pide, **Entonces** puede abrir e imprimir la
   constancia.
5. **Dado** un estudiante sin atenciones, **Cuando** abre su historial, **Entonces** ve su tarjeta con
   los antecedentes como "No registrado" y el mensaje "Todavía no tienes atenciones registradas".
6. **Dado** un estudiante, **Cuando** intenta abrir el historial, una consulta, una receta o una
   constancia de otro estudiante, **Entonces** recibe acceso denegado sin revelar si existe.

---

### Historia de usuario 5 - Consultar el historial clínico de un paciente (Prioridad: P2)

El médico busca a uno de sus pacientes por nombre o código, o pulsa "Ver Historial Clínico" desde la
ficha, y consulta sus antecedentes y atenciones anteriores.

**Por qué esta prioridad**: los antecedentes evitan errores (alergias, riesgo) y dan continuidad a la
atención (RF19).

**Prueba independiente**: desde la ficha de un paciente en espera, abrir su historial; buscar luego a
otro paciente atendido antes y a un estudiante que nunca atendió.

**Escenarios de aceptación**:

1. **Dado** un paciente en espera o en atención, **Cuando** el médico pulsa "Ver Historial Clínico",
   **Entonces** ve su tarjeta de antecedentes y sus atenciones anteriores en acordeón, de todas las
   especialidades, sin salir de la ficha en edición.
2. **Dado** el buscador de "Historial Clínico", **Cuando** escribe parte del nombre, del apellido o del
   código, **Entonces** ve solo a sus pacientes (según FR-028).
3. **Dado** un estudiante que no es su paciente, **Cuando** intenta abrir su historial, **Entonces**
   recibe acceso denegado.
4. **Dado** cualquier apertura de un historial, consulta, receta o constancia por un médico, **Cuando** ocurre, **Entonces** queda
   registrado quién lo consultó y cuándo.

---

### Historia de usuario 6 - Actualizar antecedentes y agregar adendas (Prioridad: P3)

El médico corrige los antecedentes del paciente (grupo sanguíneo, alergias, riesgo clínico,
vacunación) y, si detecta un error en una consulta que él guardó, agrega una adenda en lugar de
modificarla.

**Por qué esta prioridad**: mantiene el historial correcto y trazable (RF18), pero no bloquea la
atención diaria.

**Prueba independiente**: cambiar la alergia de un paciente y ver el registro del cambio; agregar una
adenda a una consulta propia e intentar agregarla a una ajena.

**Escenarios de aceptación**:

1. **Dado** el historial de un paciente, **Cuando** el médico edita sus antecedentes y guarda,
   **Entonces** el cambio se aplica y queda registrado el valor anterior, el nuevo, quién y cuándo, y
   la tarjeta muestra "Actualizado por … el …".
2. **Dado** que otro médico cambió los antecedentes mientras tanto, **Cuando** guarda los suyos,
   **Entonces** el sistema lo avisa y no sobrescribe en silencio.
3. **Dado** una consulta que él guardó, **Cuando** agrega una adenda con texto, **Entonces** la adenda
   queda debajo de la consulta con fecha, hora y autor, y la consulta original no cambia.
4. **Dado** una consulta de otro médico, **Cuando** intenta agregar una adenda, **Entonces** el sistema
   lo rechaza.

---

### Casos límite (Edge Cases)

- Dos pestañas del mismo médico guardan la misma ficha: se registra una sola consulta y la segunda ve
  que ya fue guardada.
- Doble pulsación en "Guardar Consulta" o reintento tras un corte: una sola consulta y una sola receta.
- Falla la conexión al guardar: se conserva el borrador, se muestra el error y se puede reintentar.
- El estudiante intenta cancelar o reprogramar una cita ya marcada como "Llegó": no se permite. Un
  cierre o cambio de horario tampoco la toca.
- Se suspende o desactiva al médico, o cambia de especialidad, con un estudiante en espera: la cita
  pasa a "Reprogramación requerida" (o se cancela, si ya tiene otra activa de la especialidad), se
  borra la llegada y el borrador, y no cuenta contra el estudiante.
- El estudiante llegó pero el médico no guarda la consulta ese día: la cita sigue Programada con su
  llegada y el borrador, y sigue en "Pacientes en espera" hasta que se guarde. Pasados 3 días aparece
  señalada como atrasada. Si se guarda después del día de la cita, es "registro tardío".
- Inasistencia marcada por error: el mismo médico la deshace el día en que la marcó; al día siguiente
  ya no puede, y se corrige con la justificación ante la DBU (RN09, feature 004).
- La llegada se marca después de los 10 minutos de tolerancia: se permite; la tolerancia solo habilita
  marcar inasistencia, no la obliga.
- Cita de días anteriores sin resultado ("Pendiente de registro"): hasta 3 días calendario después,
  el médico puede registrar la llegada y la atención como "registro tardío" o marcar la inasistencia;
  pasado ese plazo, solo la inasistencia.
- El catálogo CIE-10 no tiene el diagnóstico buscado: se muestra "Sin coincidencias en el catálogo" y
  no se aceptan códigos escritos a mano.
- El mismo medicamento se agrega dos veces a la receta: se impide y se pide editar el ítem existente.
- El diagnóstico secundario es igual al principal: se rechaza.
- Constantes vitales fuera de un rango posible (p. ej. temperatura de 60 °C): se rechazan con el rango
  admitido.
- El médico es suspendido con un borrador abierto: no puede guardarlo; el borrador se elimina.
- El mismo borrador se edita en dos equipos: el segundo guardado avisa que hay una versión más nueva y
  no la sobrescribe.
- Un estudiante desactivado: su historial se conserva y sigue disponible para sus médicos tratantes.
- Pantalla de 375 px: las secciones de la ficha, la agenda y el acordeón se apilan sin desbordar la
  página.

## Requisitos (Requirements) *(obligatorio)*

### Requisitos funcionales (Functional Requirements)

**Agenda del médico (CU-09)**

- **FR-001** (RF11 / CU-09): "Agenda de Citas" DEBE mostrar al médico sus bloques y citas del día
  elegido en orden horario, con hora, estado del bloque (libre, con cita, cerrado con motivo) y, por
  cada cita, código, nombre y código del estudiante y estado. El motivo de consulta se muestra solo en
  citas Programadas o Atendidas.
- **FR-002** (RF11 / CU-09): DEBE ofrecer una vista semanal de lunes a sábado con el número de citas
  por día, y navegar entre días y semanas dentro de la agenda publicada y de las semanas pasadas.
- **FR-003** (RF11 / CU-09): DEBE permitir marcar "Llegó" en una cita Programada propia el día de la
  cita (hora de Lima), o después según FR-003a; se registra la hora de llegada y la cita sigue Programada.
- **FR-003a** (RF11, RF17 / CU-09, CU-12): Para una cita propia que sigue Programada sin llegada, el
  médico DEBE poder registrar la llegada y luego la atención hasta 3 días calendario después de la
  fecha de la cita (hora de Lima). La llegada y la consulta quedan marcadas como "registro tardío",
  con la fecha y hora reales en que se registraron, visibles para el estudiante y los médicos. Una
  llegada ya registrada permite guardar la consulta aun pasado ese plazo. Toda consulta guardada
  después del día de la cita (hora de Lima) es "registro tardío".
- **FR-004** (RF14 / CU-09; RN06): DEBE permitir marcar la inasistencia de una cita Programada propia,
  sin llegada registrada, solo cuando han pasado al menos 10 minutos desde su hora de inicio, previa
  confirmación. Antes de ese momento, la acción se rechaza indicando desde qué hora es posible.
- **FR-005** (RF14 / CU-09; RN09): Una inasistencia no libera el bloque. El médico que la marcó DEBE
  poder deshacerla solo el mismo día en que la marcó (hora de Lima): la cita vuelve a Programada y
  queda registrado quién la deshizo y cuándo. Después de ese día solo se corrige con la justificación
  ante la DBU (feature 004), que también crea las penalidades.
- **FR-005a** (RF11 / CU-09): El médico DEBE poder deshacer una llegada que marcó, el mismo día en que
  la marcó (hora de Lima) y mientras no haya consulta guardada. El borrador se conserva y la anulación
  queda registrada.
- **FR-006** (RF11 / CU-09): "Pacientes en espera" DEBE listar las citas propias con llegada
  registrada y sin consulta guardada, ordenadas por hora de la cita, con el tiempo transcurrido desde
  la llegada y la acción "Atender". Las citas con más de 3 días se señalan como atrasadas.
- **FR-007** (RF11 / CU-09): Una cita con llegada registrada NO DEBE poder cancelarse ni reprogramarse
  por el estudiante, ni verse afectada por cierres o cambios de horario. Única excepción: si el médico
  es suspendido, desactivado o cambia de especialidad, la cita DEBE pasar a "Reprogramación requerida",
  borrarse la llegada y no contar contra el estudiante. Si el estudiante ya tiene otra cita activa de
  esa especialidad, la cita en espera DEBE quedar Cancelada con el mismo motivo, sin contar como
  cancelación suya: nunca quedan dos activas (feature 002, FR-019).

**Ficha de atención (CU-12)**

- **FR-008** (RF16 / CU-12): La ficha DEBE abrirse solo para una cita propia con llegada registrada, y
  mostrar el encabezado del médico, la tarjeta del estudiante (nombre, código, escuela y N° de
  historia; no se muestran edad ni sexo, que el sistema no registra) y las seis secciones numeradas de
  la historia 2, con el acceso "Ver Historial Clínico".
- **FR-009** (RF16 / CU-12): La sección 1 DEBE registrar constantes vitales opcionales con rangos
  posibles: presión arterial (sistólica 60–250 y diastólica 30–150 mmHg), frecuencia cardiaca (30–220
  lpm), frecuencia respiratoria (5–60 rpm), temperatura (34–43 °C), saturación de oxígeno (50–100 %),
  peso (20–300 kg) y talla (100–230 cm), con el índice de masa corporal calculado. Temperatura y peso
  admiten un decimal; el resto son enteros. La presión arterial se registra con ambos valores o
  ninguno, y la sistólica debe ser mayor que la diastólica.
- **FR-010** (RF16 / CU-12): La sección 2 DEBE registrar el motivo de consulta y los síntomas
  (anamnesis) en un solo campo, obligatorio, de hasta 2000 caracteres, y mostrar como referencia el motivo escrito al
  reservar.
- **FR-011** (RF16 / CU-12): La sección 3 DEBE registrar el examen físico, opcional, de hasta 2000
  caracteres.
- **FR-012** (RF16 / CU-12): La sección 4 DEBE exigir un diagnóstico principal y admitir un secundario
  distinto, ambos elegidos de un catálogo CIE-10 con búsqueda por código o descripción (sin
  distinguir mayúsculas ni tildes) y cada uno con tipo presuntivo o definitivo, que el médico elige
  sin valor inicial.
- **FR-013** (RF16 / CU-12): La sección 5 DEBE registrar el tratamiento (indicaciones, obligatorio si
  hay receta, de hasta 2000 caracteres, y duración opcional de 1 a 365 días enteros) y los ítems de receta de FR-020.
- **FR-014** (RF16 / CU-12): La sección 6 DEBE registrar observaciones y recomendaciones, obligatorio,
  de hasta 2000 caracteres, y la opción "Descanso médico (24 h)".
- **FR-015** (RF16 / CU-12): Si faltan los síntomas o las observaciones, "Guardar Consulta" DEBE
  rechazarse con el mensaje "Faltan completar síntomas u observaciones"; sin diagnóstico principal,
  con "Selecciona el diagnóstico principal (CIE-10)"; con receta y sin indicaciones, con "Faltan las
  indicaciones del tratamiento". Cada campo pendiente se señala y el foco va al primero.
- **FR-016** (RF16 / CU-12): La ficha DEBE guardar un borrador automáticamente como máximo 10 segundos
  después de cada cambio y al salir, recuperable desde cualquier equipo por el médico que atiende, con
  la hora del último guardado visible. El borrador solo lo ve ese médico y no forma parte del
  historial. Se elimina al guardar la consulta, cuando la cita pasa a Cancelada o "Reprogramación
  requerida", cuando el médico es suspendido, desactivado o cambia de especialidad o, sin llegada
  registrada, al vencer el plazo de registro tardío. El borrador no es un registro del sistema: su
  eliminación física es la única excepción a FR-033 de la feature 001. Un guardado sobre una
  versión más antigua DEBE avisar sin sobrescribir.
- **FR-016a** (RF16; RNF05): Ningún dato clínico DEBE quedar almacenado en el equipo del usuario. Sin
  conexión, el texto permanece en pantalla con el aviso de que no está guardado y se advierte antes de
  salir.
- **FR-017** (RF17, RF20 / CU-12, CU-14): Al guardar, en una sola operación, DEBEN quedar registrados
  la consulta (fechas de atención y de registro, y médico), sus diagnósticos, el tratamiento, la receta si la hay y la
  constancia de descanso si se marcó; la cita DEBE pasar a Atendida, salir de "Pacientes en espera" y
  la consulta DEBE aparecer en el historial clínico del estudiante. Si algo falla, no se guarda nada.
- **FR-018** (RF17 / CU-12): Cada cita DEBE tener como máximo una consulta; un segundo guardado se
  rechaza indicando que la consulta ya fue registrada.
- **FR-019** (RF17 / CU-12, CU-14): Una consulta guardada NO DEBE modificarse ni borrarse por nadie. El
  médico que la registró DEBE poder agregarle adendas de 5 a 1000 caracteres, con fecha, hora y autor.

**Receta digital (CU-17)**

- **FR-020** (RF23 / CU-17): Cada ítem de receta DEBE tener un medicamento del catálogo de farmacia,
  dosis, frecuencia y duración (hasta 100 caracteres cada una) y una cantidad entera de 1 a 999;
  máximo 10 ítems y sin repetir medicamento en la misma receta.
- **FR-021** (RF23, RF24 / CU-17; RN12): Si el medicamento tiene stock por debajo del mínimo, DEBE
  mostrarse un aviso que no impide recetarlo, también si no tiene stock. Un medicamento vencido NO
  DEBE poder recetarse. Emitir una receta no descuenta stock.
- **FR-022** (RF23 / CU-17): Al guardar una consulta con ítems DEBE emitirse una receta con código
  `R-AAAA-NNNNN` correlativo por año, que nunca se reutiliza, y fecha de emisión.
- **FR-022a** (RF23 / CU-17): El médico que registró una consulta DEBE poder emitir recetas
  complementarias hasta 3 días calendario después del día en que se guardó la consulta (hora de Lima),
  con las mismas reglas de FR-020 y FR-021 y su propio código `R-AAAA-NNNNN`; máximo 2 vigentes por
  consulta. Si repite un medicamento de otra receta vigente de esa consulta, se avisa sin impedirlo.
  Cada una queda vinculada a la consulta y genera una adenda automática ("Receta complementaria R-…
  emitida"); la consulta no cambia.
- **FR-022b** (RF23 / CU-17): El médico que emitió una receta DEBE poder anularla con un motivo de 5 a
  200 caracteres, hasta 3 días calendario después del día de su emisión. La receta no se borra: se
  muestra como "ANULADA", con motivo y fecha, su vista impresa lo indica como no válida y se agrega
  una adenda automática.
- **FR-023** (RF23 / CU-17): La receta DEBE tener una vista imprimible en una hoja A4 con su código,
  fecha, estudiante (nombre y código), N° de historia, código de cita, médico (nombre, especialidad y
  colegiatura), diagnóstico principal, ítems, la marca de complementaria si lo es y la leyenda de que
  no lleva firma digital certificada.
- **FR-023a** (RF16 / CU-12; RNF05): La constancia de descanso médico DEBE tener código
  `DM-AAAA-NNNNN` correlativo por año y sin reutilizar, y una vista imprimible en A4 con estudiante
  (nombre y código), inicio y fin (24 horas desde la hora de la cita), médico y la misma leyenda. NO
  DEBE incluir diagnóstico ni otro dato clínico. Solo se otorga al guardar la consulta, también en un
  registro tardío, aunque las 24 horas ya hayan pasado.

**Historial clínico (CU-13, CU-14)**

- **FR-024** (RF18 / CU-14): Cada estudiante DEBE tener un único historial clínico con número
  `HC-AAAA-NNNN`, donde el año es el de su creación, que nunca se reutiliza. Se crea al dar de alta la
  cuenta; los estudiantes ya existentes lo reciben al instalar esta feature.
- **FR-025** (RF18 / CU-14): El historial DEBE guardar como antecedentes: grupo sanguíneo (A+, A−, B+,
  B−, AB+, AB−, O+, O− o No registrado), alergias (texto de hasta 500 caracteres, como "Ninguna
  conocida", o No registrado), riesgo clínico (Bajo, Moderado, Alto o No registrado, con nota opcional
  de hasta 200 caracteres) y vacunación (Completa, Incompleta o No registrada, con nota opcional de
  hasta 200 caracteres).
- **FR-026** (RF18 / CU-14): El médico tratante DEBE poder editar los antecedentes; cada cambio queda
  registrado con campo, valor anterior, valor nuevo, autor y fecha. Si otro usuario los cambió desde
  que los abrió, se avisa y no se sobrescribe.
- **FR-027** (RF19 / CU-13): La vista del historial DEBE mostrar la tarjeta del paciente (FR-025,
  número de historia, nombre, escuela y última actualización de antecedentes) y sus atenciones en
  acordeón, de la más reciente a la más antigua según su fecha de atención y de 10 en 10, con el contenido de la historia 4.
- **FR-028** (RF19 / CU-13): El médico DEBE poder buscar a sus pacientes por nombre, apellidos o código
  de estudiante, sin distinguir mayúsculas ni tildes. Es paciente de un médico el estudiante que
  cumple alguna condición: tiene una consulta registrada por él (el acceso se mantiene aunque el
  médico cambie de especialidad); tiene con él una cita de hoy Programada o Atendida; o tiene con él
  una cita Programada con llegada registrada o dentro del plazo de registro tardío. Las citas
  Canceladas o en "Reprogramación requerida" no cuentan.
- **FR-029** (RF19 / CU-13; RNF05): Cada apertura por un médico de un historial, consulta, receta o
  constancia, y cada acceso denegado a datos clínicos de cualquier usuario, DEBEN quedar registrados
  con usuario, estudiante, tipo de recurso, fecha y hora.

**Vista del estudiante**

- **FR-030** (RF19, RF23 / CU-13, CU-17): La página "Expediente Clínico & Farmacología" DEBE mostrar la
  tarjeta de FR-027 y las pestañas "Historial de Consultas" y "Recetas y Farmacia" con su conteo.
  "Historial Clínico" abre la primera pestaña y "Recetas Médicas", la segunda. El estudiante DEBE ver
  todo el contenido de sus consultas (secciones 1 a 6, receta, descanso y adendas); el borrador nunca.
- **FR-031** (RF23 / CU-17): "Recetas y Farmacia" DEBE listar las recetas del estudiante con código,
  fecha, médico, especialidad e ítems, de la más reciente a la más antigua, con acceso a su vista
  imprimible.
- **FR-032** (RF11, RF19 / CU-09, CU-13): Las opciones de menú "Agenda de Citas" e "Historial Clínico"
  del médico, y "Historial Clínico" y "Recetas Médicas" del estudiante, DEBEN quedar habilitadas.

**Permisos, privacidad y registro**

- **FR-033** (RF03 / CU-03; RNF04, RNF05): El sistema DEBE aplicar en cada operación esta matriz de
  acceso, que amplía la de la feature 002:

  | Operación | Estudiante | Médico | Administrador |
  |---|---|---|---|
  | Ver la agenda, marcar o deshacer llegada e inasistencia | No | Solo sus citas | No |
  | Ver motivo de consulta de una cita | Solo sus citas | Solo sus citas Programadas o Atendidas | No |
  | Buscar pacientes | No | Solo sus pacientes | No |
  | Crear, ver y editar borradores | No | Solo de sus citas | No |
  | Buscar en los catálogos CIE-10 y de medicamentos | No | Sí | No en esta feature |
  | Registrar una consulta y emitir receta | No | Solo sus citas con llegada | No |
  | Emitir receta complementaria | No | Solo a sus consultas, 3 días | No |
  | Anular una receta | No | Solo las suyas, 3 días | No |
  | Ver historial, consultas, recetas y constancias | Solo los propios | Solo de sus pacientes | No |
  | Editar antecedentes | No | Solo de sus pacientes | No |
  | Agregar adendas | No | Solo a sus consultas | No |

- **FR-034** (RF16–RF20, RF23 / CU-09, CU-12–CU-14, CU-17): Cada llegada e inasistencia (y sus
  anulaciones), consulta, receta (y su anulación), constancia, cambio de antecedentes y adenda DEBE
  quedar registrada con fecha, hora y autor. Estos registros y los de FR-029 NO DEBEN poder editarse ni
  borrarse, se conservan sin plazo de vencimiento y en esta feature no tienen pantalla de consulta.
- **FR-035** (RF19 / CU-13; RNF05): Un acceso denegado a datos clínicos NO DEBE revelar si el recurso existe. Los
  mensajes de error y los registros técnicos NO DEBEN contener datos clínicos.
- **FR-036** (RF11, RF14 / CU-09): Las reglas de plazo (día de la cita, 10 minutos de tolerancia,
  y plazos de 3 días del registro tardío, de la receta complementaria y de la anulación) DEBEN
  evaluarse con la hora oficial del Perú (Lima), no con la del dispositivo. Un plazo de 3 días termina a
  las 23:59 del tercer día calendario posterior a su fecha de referencia. La fecha de atención de una
  consulta es la fecha y hora de su cita; la de su registro se muestra aparte.

**Datos de demostración**

- **FR-037** (RF16, RF23; RNF05): Todos los entornos DEBEN incluir el catálogo CIE-10 de unos 60 códigos
  frecuentes en atención universitaria. Los entornos local y de demostración DEBEN cargar además un
  catálogo ficticio de medicamentos (alguno bajo el stock mínimo), historiales con antecedentes,
  consultas atendidas con recetas y un descanso médico, y citas de hoy para cada médico, todo
  ficticio.

### Entidades clave (Key Entities)

- **HistorialClinico**: uno por estudiante: número de historia, antecedentes (grupo sanguíneo,
  alergias, riesgo clínico, vacunación), autor y fecha de su última actualización.
- **CambioAntecedente**: registro de un cambio de antecedente: campo, valor anterior y nuevo, autor y
  fecha.
- **Consulta**: atención de una cita (como máximo una): fechas de atención y de registro, médico, constantes vitales,
  motivo y síntomas, examen físico, observaciones y recomendaciones, y si otorgó descanso médico.
  Inmutable una vez guardada.
- **BorradorConsulta**: contenido en edición de la ficha de una cita, de su médico, con la hora del
  último guardado.
- **Diagnostico**: código CIE-10, descripción, tipo (presuntivo o definitivo) y si es principal o
  secundario; pertenece a una consulta.
- **Tratamiento**: indicaciones y duración en días; pertenece a una consulta.
- **Receta** y **DetalleReceta**: receta con código, fecha de emisión, si es complementaria y datos de
  anulación (motivo y fecha), de una consulta (una principal como máximo y complementarias); cada detalle
  con medicamento, dosis, frecuencia, duración y cantidad.
- **DescansoMedico**: constancia de 24 horas de una consulta, con código `DM-AAAA-NNNNN`, inicio y
  fin, sin diagnóstico.
- **Adenda**: texto añadido a una consulta por su médico, con fecha y hora.
- **CodigoCIE10**: código y descripción del catálogo.
- **Medicamento**: código, nombre, presentación, stock, stock mínimo y fecha de vencimiento; aquí solo se consulta (su
  gestión es de la feature 004).
- **AccesoHistorial**: registro de cada apertura de datos clínicos por un médico y de cada acceso
  denegado.
- **CitaMedica**: definida en la feature 002; se añade la hora de llegada.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: Un médico registra una atención completa con dos diagnósticos y una receta de dos
  medicamentos en menos de 5 minutos de captura.
- **SC-002**: Con conexión, ante un cierre accidental de la ficha se pierden como máximo los últimos
  10 segundos de escritura; sin conexión, el médico recibe el aviso de que no está guardado.
- **SC-003**: El 100 % de los intentos de marcar inasistencia antes de los 10 minutos de tolerancia se
  rechazan, incluido el límite exacto de 10 minutos, que sí se admite.
- **SC-004**: Tras guardar una consulta, la cita figura como Atendida y la atención aparece en el
  historial del estudiante en su siguiente consulta, sin pasos adicionales.
- **SC-005**: El 100 % de los intentos de ver o modificar historiales, consultas, recetas o
  constancias fuera de la matriz de FR-033 devuelven acceso denegado.
- **SC-006**: En el 100 % de las pruebas, una consulta guardada no puede modificarse ni borrarse.
- **SC-007**: Ante dos guardados simultáneos de la misma ficha se registra exactamente una consulta y
  una receta.
- **SC-008**: Los resultados de la búsqueda CIE-10 y de medicamentos aparecen en menos de 1 segundo
  desde que se escriben 2 caracteres.
- **SC-009**: La agenda del día, la ficha y el historial se muestran en menos de 2,5 segundos en una
  conexión móvil 4G.
- **SC-010**: La receta y la constancia de descanso se imprimen en una sola hoja A4.
- **SC-011**: La agenda, la ficha y el expediente se usan de 375 px a 1440 px sin desplazamiento
  horizontal de la página.
- **SC-012**: Marcar llegada, registrar una atención y consultar el historial se completan solo con el
  teclado, con foco visible y sin incumplimientos de contraste ni de etiquetas según WCAG 2.1 AA.

## Supuestos (Assumptions)

**Dependencias**

- La feature 001 aporta acceso, roles, médicos (con especialidad y número de colegiatura) y
  estudiantes; la feature 002, la agenda de bloques y las citas.
- La gestión de penalidades, la marca automática de inasistencias y las notificaciones (CU-10, CU-11)
  son de la feature 004. Una inasistencia marcada aquí cuenta para RN03 cuando esa feature la evalúe.
- La administración del inventario de farmacia y la dispensación (CU-18, RF24) son de la feature 004;
  aquí el catálogo de medicamentos solo se consulta.
- El aviso de vencimiento próximo (menos de 90 días, RN12) es de la feature 004; aquí solo se impide
  recetar lo vencido.

**Decisiones por defecto**

- No hay rol de enfermería: el médico registra las constantes vitales en la sección 1.
- El administrador no ve datos clínicos; RNF05 lo permite, pero se aplica el mínimo necesario (Ley
  29733). Las estadísticas de atenciones son de la feature 004.
- Catálogo CIE-10: subconjunto precargado de unos 60 códigos; no se integra un servicio externo.
- El descanso médico genera una constancia imprimible; no se envía a la facultad.
- Un historial recién creado tiene los antecedentes como "No registrado".
- La llegada no tiene un estado propio para el estudiante: su cita sigue mostrándose "Programada"
  hasta que se guarda la consulta.
- El inicio del médico no cambia en esta feature; la agenda tiene su propia opción de menú.

**Diferencias deliberadas con los prototipos** (sin respaldo en un RF o contradictorios)

- No se incluyen: fotografías (se usan iniciales), "Ficha Estudiantil", insignia "Estudiante Regular",
  datos de matrícula (semestre o ciclo), "Registrado por Enf. Triage", "Farmacia Central Conectada",
  la validación "Catálogo de Salud Integral UNSCH / MINSA" ni el conmutador de rol.
- La constancia de descanso no "se envía al decanato": solo se imprime.
- Los códigos de cita por especialidad del prototipo se muestran como `C-AAAA-NNNNN` (feature 002).
- Los nombres y datos personales y clínicos de los prototipos no se reutilizan (Ley 29733).
