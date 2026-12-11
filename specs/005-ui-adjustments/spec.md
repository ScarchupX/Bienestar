# Especificación de feature: Ajustes de interfaz y asistente virtual

**Rama de la feature**: `005-ui-adjustments`

**Creada**: 2026-12-10

**Estado**: Aprobada (2026-12-10)

**Entrada**: Feature 005 del "Sistema Web de Gestión de Citas de Bienestar Universitario UNSCH",
pedida por los analistas tras probar las features 001–004: (1) el "Panel Administrativo" muestra solo
el dashboard y cada función administrativa pasa a la barra lateral con su propia página; (2) la agenda
del médico muestra las citas en un calendario; (3) las acciones rápidas del estudiante "Historial
Clínico" y "Recetas Vigentes" dejan de decir "Próximamente"; (4) la reserva de cita muestra un solo
paso a la vez; (5) un asistente virtual gratuito responde preguntas del estudiante.
Requisitos: RF03, RF07, RF11, RF18, RF21–RF25 (`docs/contexto/requisitos.md`; RF25 y CU-19 se
añaden con esta feature).

**Qué y por qué**: el sistema ya cumple sus funciones, pero al usarlo cuesta encontrarlas: el
administrador tiene todo apilado en una sola página, el médico no ve su semana de un vistazo, el
estudiante ve como pendientes cosas que ya funcionan y la reserva no se siente como un proceso por
pasos. Además, el estudiante necesita resolver dudas frecuentes sin ir a la oficina.

## Clarificaciones (Clarifications)

### Session 2026-12-10

- Q: ¿Cómo debe verse el calendario del médico? → A: Semana con horas: días en columnas y cada cita en su hora; en el celular, un día a la vez (FR-012).
- Q: ¿Qué debe hacer el asistente si el estudiante escribe un dato personal? → A: No enviar la pregunta y pedirle que borre el dato (FR-019a).
- Q: ¿La especialidad y el médico aparecen vacíos o ya elegidos en el paso 1? → A: Vacíos; el estudiante los elige y pulsa "Continuar" (FR-002a).
- Q: ¿Cómo abre el estudiante el asistente? → A: Con un botón flotante en la esquina inferior derecha, que abre una ventana de chat sobre la página (FR-016).
- Q: ¿Qué ve primero el administrador al entrar? → A: El "Panel Administrativo"; se quita "Inicio" de su menú (FR-007, FR-007a).

Decisiones tras revisar `checklists/assistant-ui.md`:

- Q: ¿De dónde saca las respuestas el asistente? → A: De un contenido oficial único dentro del sistema (FR-017a).
- Q: ¿Y los datos personales que el bloqueo no detecta? → A: Los cubre el aviso; la conversación no se guarda ni se registra, y el riesgo se acepta (FR-019b).
- Q: ¿Cuándo se reinicia el límite de preguntas? → A: A medianoche de Lima; solo cuentan las preguntas con respuesta (FR-022).
- Q: ¿Cuándo responde la inteligencia artificial real? → A: En el sitio publicado; en desarrollo y pruebas, modo simulado (FR-024).
- Q: ¿Cómo se comprueba que responde bien? → A: Con 15 preguntas frecuentes y 10 que debe rechazar, en `assistant-test-questions.md` (SC-005, SC-006).
- Q: ¿Qué pasa si recarga la página a mitad de la reserva? → A: Vuelve al paso 1; no se guarda nada (FR-003a).
- Q: ¿Qué horas muestra el calendario y qué pasa con dos citas en un horario? → A: De la primera a la última hora de la semana; las citas se apilan con la vigente primero (FR-012a).
- Q: ¿Cuándo muestra el calendario un solo día? → A: Con menos de 768 px de ancho (FR-012).
- Q: ¿Cuándo ve el administrador "Correo Simulado"? → A: Siempre, como hoy (FR-007).
- Q: ¿Se cumple "1 clic" en el celular? → A: No; en celular son 2 toques (SC-003).

Decisiones tras `/speckit-analyze`:

- Q: ¿Qué responde el asistente si preguntan por cancelar o reprogramar con menos de 24 horas? → A: Que se puede, pero queda registrado como cancelación o cambio tardío (FR-017a).
- Q: ¿Qué muestra el calendario un domingo? → A: La semana siguiente, empezando por el lunes (FR-012).

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia de usuario 1 - Reservar una cita paso a paso (Prioridad: P1)

El estudiante reserva viendo un solo paso a la vez: primero especialidad y médico, después fecha y
horario, y al final el resumen y la confirmación. Avanza con "Continuar" y puede volver atrás.
Trazabilidad: **RF07 / CU-05; RF08 / CU-04; RNF01**.

**Por qué esta prioridad**: es el proceso central del sistema y hoy abre directamente en el paso 2,
con los tres pasos mezclados en una sola página.

**Prueba independiente**: con un estudiante de demostración, abrir "Horarios Disponibles", completar
los tres pasos, retroceder una vez a cada paso anterior y confirmar la cita.

**Escenarios de aceptación**:

1. **Dado** un estudiante, **Cuando** abre la reserva, **Entonces** ve solo el paso 1 (especialidad,
   médico y lugar de atención), marcado como "En curso", sin especialidad ni médico elegidos.
2. **Dado** el paso 1 con especialidad y médico elegidos, **Cuando** pulsa "Continuar", **Entonces**
   ve solo el paso 2 (calendario y horarios de ese médico) y el paso 1 figura como "Listo" con lo
   elegido.
3. **Dado** el paso 2 sin un horario elegido, **Cuando** intenta continuar, **Entonces** permanece en
   el paso 2 y se le indica que elija un horario.
4. **Dado** un horario elegido, **Cuando** pulsa "Continuar", **Entonces** ve solo el paso 3 con el
   resumen, el motivo de consulta, la aceptación del reglamento y "Confirmar Cita Médica".
5. **Dado** el paso 3 completo, **Cuando** confirma, **Entonces** ve el éxito con el código de la cita
   y el acceso a su ticket.
6. **Dado** el paso 2 o 3, **Cuando** pulsa "Atrás" y vuelve sin cambiar nada, **Entonces** conserva
   especialidad, médico, fecha, horario, motivo y aceptación.
7. **Dado** que otro estudiante tomó el horario, **Cuando** intenta confirmar, **Entonces** regresa al
   paso 2 con un aviso, los horarios actualizados y el motivo conservado.

---

### Historia de usuario 2 - Entrar a historial y recetas desde el inicio (Prioridad: P1)

Desde "Acciones rápidas", el estudiante abre su historial clínico y sus recetas.
Trazabilidad: **RF18, RF19 / CU-13; RF23 / CU-17; RNF01**.

**Por qué esta prioridad**: hoy el sistema dice "Próximamente" sobre funciones que ya existen, lo que
parece un error a cualquiera que lo pruebe.

**Prueba independiente**: entrar como estudiante y abrir las dos acciones desde el inicio.

**Escenarios de aceptación**:

1. **Dado** el inicio del estudiante, **Cuando** pulsa "Historial Clínico", **Entonces** llega a la
   misma página que abre esa opción de la barra lateral.
2. **Dado** el inicio del estudiante, **Cuando** pulsa "Recetas Vigentes", **Entonces** llega a la
   misma página que abre "Recetas Médicas" en la barra lateral.
3. **Dado** el inicio del estudiante, **Cuando** revisa las acciones rápidas, **Entonces** ninguna
   dice "Próximamente".

---

### Historia de usuario 3 - Administrar cada función desde la barra lateral (Prioridad: P2)

El administrador ve en el "Panel Administrativo" solo los indicadores, y abre cada función desde su
propia opción de la barra lateral.
Trazabilidad: **RF03 / CU-03; RF21 / CU-15; RF14, RF15 / CU-10; RF22 / CU-16; RF24 / CU-18; RNF01**.

**Por qué esta prioridad**: mejora el trabajo diario, pero hoy todas las funciones ya se pueden usar.

**Prueba independiente**: entrar como administrador, comprobar que el panel muestra solo los
indicadores y abrir cada opción nueva del menú haciendo una operación en ella.

**Escenarios de aceptación**:

1. **Dado** un administrador, **Cuando** abre "Panel Administrativo", **Entonces** ve las cuatro
   tarjetas de indicadores y ninguna tabla ni formulario de gestión.
2. **Dado** un administrador, **Cuando** inicia sesión, **Entonces** llega al "Panel Administrativo"
   y en la barra lateral ve Panel Administrativo, Usuarios, Horarios de Atención, Correo Simulado,
   Penalidades, Farmacia, Reportes y Mi Perfil.
3. **Dado** la barra lateral, **Cuando** pulsa una opción, **Entonces** abre una página con solo esa
   función, con las mismas operaciones que tenía, y la opción queda resaltada.
4. **Dado** el indicador "Alertas de farmacia", **Cuando** pulsa "Ver ítems", **Entonces** abre
   Farmacia mostrando los medicamentos con alerta.
5. **Dado** un estudiante o un médico, **Cuando** intenta abrir una de esas páginas, **Entonces** no
   puede verla.

---

### Historia de usuario 4 - Ver la agenda como calendario (Prioridad: P2)

El médico ve sus citas ubicadas en un calendario, según el día y la hora, y actúa sobre ellas desde
ahí.
Trazabilidad: **RF11 / CU-09; RNF01**.

**Por qué esta prioridad**: permite entender la carga de trabajo de un vistazo; hoy es una lista de
cajas y la semana solo muestra cuántas citas hay por día.

**Prueba independiente**: entrar como médico de demostración, abrir "Agenda de Citas", moverse entre
semanas y marcar la llegada de un estudiante desde el calendario.

**Escenarios de aceptación**:

1. **Dado** un médico con citas, **Cuando** abre su agenda en una computadora, **Entonces** ve la
   semana actual con los días en columnas y las horas en filas, y cada cita en su día y hora con el
   nombre del estudiante y su estado. En un celular ve el día actual y puede pasar de un día a otro.
2. **Dado** el calendario, **Cuando** selecciona una cita, **Entonces** ve su detalle y las mismas
   acciones que hoy (atender, marcar o deshacer llegada, marcar o deshacer inasistencia).
3. **Dado** el calendario, **Cuando** va al periodo anterior o siguiente, elige una fecha o pulsa
   "Hoy", **Entonces** el calendario muestra el periodo correspondiente.
4. **Dado** horarios libres, ocupados y cerrados, **Cuando** mira el calendario, **Entonces** los
   distingue por texto o forma, no solo por color.

---

### Historia de usuario 5 - Resolver dudas con el asistente virtual (Prioridad: P3)

El estudiante escribe una pregunta sobre citas, horarios de atención o reglamento y recibe una
respuesta en español.
Trazabilidad: **RF25 / CU-19; RNF01, RNF05**.

**Por qué esta prioridad**: es una función nueva que ayuda, pero el sistema funciona sin ella.

**Prueba independiente**: entrar como estudiante, preguntar cómo cancelar una cita, pedir un dato
personal y comprobar el mensaje cuando el asistente no está disponible.

**Escenarios de aceptación**:

1. **Dado** un estudiante en cualquier página, **Cuando** pulsa el botón flotante del asistente,
   **Entonces** se abre una ventana de chat sobre la página con un aviso de que es una inteligencia
   artificial, que puede equivocarse y que no escriba datos personales ni de salud.
2. **Dado** el asistente abierto, **Cuando** pregunta "¿Cómo cancelo una cita?", **Entonces** recibe
   una respuesta acorde con las reglas vigentes (incluida la anticipación de 24 horas).
3. **Dado** una pregunta sobre sus propios datos (p. ej. "¿cuándo es mi cita?"), **Cuando** la envía,
   **Entonces** el asistente explica que no tiene acceso a ellos y le indica dónde verlos.
4. **Dado** una pregunta médica (síntomas, diagnóstico o medicación), **Cuando** la envía, **Entonces**
   el asistente no da consejo médico, sugiere agendar una cita y muestra el aviso de urgencias.
5. **Dado** que el cupo gratuito del día se agotó o el servicio falla, **Cuando** envía una pregunta,
   **Entonces** ve "El asistente no está disponible por el momento" y el resto del sistema funciona.
6. **Dado** una pregunta con un correo, DNI, código o teléfono, **Cuando** intenta enviarla,
   **Entonces** no se envía, se le pide borrar el dato y conserva lo que escribió.

### Casos límite

- Especialidad sin médicos programados: el paso 1 lo explica y no deja continuar.
- Cambiar de especialidad o médico después de elegir horario: se descartan fecha y horario, y se
  conserva el motivo.
- Estudiante con penalidad activa: puede recorrer los pasos 1 y 2; el paso 3 muestra la suspensión y
  no permite confirmar.
- Recargar o salir a mitad de la reserva: al volver se empieza en el paso 1.
- Un horario con una cita cancelada y otra vigente: se ven las dos, la vigente primero.
- Una dirección guardada de una sección del panel anterior abre la página nueva correspondiente.
- Día sin horarios o semana sin citas: el calendario lo indica en vez de quedar en blanco (en el
  celular, un día sin horarios dice "Sin horarios este día").
- Pantalla de 375 px: el calendario se puede leer y usar sin desplazar la página en horizontal.
- El estudiante envía una pregunta vacía o demasiado larga, o supera su límite diario: se le explica
  por qué no se envió.
- El estudiante pide al asistente que ignore sus instrucciones o que hable de otro tema: responde que
  solo atiende dudas sobre el sistema de citas.

## Requisitos *(obligatorio)*

### Requisitos funcionales

**Reserva por pasos (CU-05)** — precisa FR-014 y FR-015 de la feature 002

- **FR-001** (RF07 / CU-05; RNF01): La reserva DEBE mostrar un solo paso a la vez, empezando siempre
  por el paso 1, con un indicador del paso actual y de los completados.
- **FR-002** (RF07, RF08 / CU-04, CU-05): El paso 1 DEBE contener especialidad, médico, ficha del
  médico y lugar de atención; el paso 2, los cupos del mes, el calendario y los horarios; el paso 3, el
  resumen, el motivo de consulta, el reglamento, "Confirmar Cita Médica", "Limpiar Selección" y, tras
  confirmar, el código y el ticket.
- **FR-002a** (RF07 / CU-05): En el paso 1 la especialidad y el médico DEBEN empezar sin elegir, y
  también tras hacer otra reserva. Al cambiar de especialidad, el médico vuelve a quedar sin elegir.
- **FR-003** (RF07 / CU-05): "Continuar" DEBE avanzar solo si el paso actual está completo; si no,
  DEBE indicar qué falta. "Atrás" DEBE volver al paso anterior sin perder lo elegido ni lo escrito.
- **FR-003a** (RF07 / CU-05): Si el estudiante recarga la página o sale de la reserva, al volver DEBE
  empezar en el paso 1 sin nada elegido. No se guarda ningún borrador.
- **FR-004** (RF07 / CU-05; RN08): Si el horario deja de estar disponible al confirmar, el sistema
  DEBE volver al paso 2, avisar y conservar especialidad, médico, fecha y motivo.
- **FR-005** (RF07 / CU-05): Las demás reglas de reserva de la feature 002 NO cambian.

**Accesos del estudiante**

- **FR-006** (RF19, RF23 / CU-13, CU-17): Las acciones rápidas "Historial Clínico" y "Recetas
  Vigentes" DEBEN abrir las mismas páginas que sus opciones del menú. Reemplaza el "Próximamente" de la
  feature 002.

**Administración por páginas** — reemplaza la página única de las features 001, 002 y 004

- **FR-007** (RF03 / CU-03): El menú del administrador DEBE ser: Panel Administrativo, Usuarios,
  Horarios de Atención, Correo Simulado, Penalidades, Farmacia, Reportes y Mi Perfil. Modifica FR-011
  de la feature 001. "Correo Simulado" se muestra siempre al administrador, como hoy.
- **FR-007a** (RF03 / CU-03): El "Panel Administrativo" DEBE ser la página de inicio del
  administrador: se abre al iniciar sesión y cuando intenta ir a "Inicio". Médicos y estudiantes
  conservan su "Inicio".
- **FR-008** (RF22 / CU-16): "Panel Administrativo" DEBE mostrar únicamente el encabezado y los cuatro
  indicadores de la feature 004.
- **FR-009** (RF03, RF14, RF15, RF21, RF22, RF24): Cada función DEBE tener su propia página, con las
  mismas operaciones, datos y reglas que tenía como sección del panel.
- **FR-010** (RF03 / CU-03; RNF04): Esas páginas DEBEN ser accesibles solo para administradores.
- **FR-011** (RF24 / CU-18): Los enlaces internos que llevaban a una sección (incluido "Ver ítems")
  DEBEN abrir la página nueva con el mismo filtro.

**Calendario del médico (CU-09)** — modifica FR-001 y FR-002 de la feature 003

- **FR-012** (RF11 / CU-09): "Agenda de Citas" DEBE mostrar los bloques y citas en un calendario
  semanal de lunes a sábado: los días en columnas, las horas en filas y cada cita en su día y hora. Con
  menos de 768 px de ancho DEBE mostrar un día a la vez. Un domingo (hoy o elegido) DEBE mostrarse
  como el lunes siguiente, y al pasar de día en día se salta del sábado al lunes y del lunes al sábado.
  Reemplaza las vistas "Día" y "Semana" actuales.
- **FR-012a** (RF11 / CU-09): Las filas DEBEN ir desde la primera hasta la última hora en que el médico
  tenga bloques o citas en la semana mostrada. Si un horario tiene varias citas (p. ej. una cancelada y
  otra nueva), DEBEN verse una debajo de otra, con la vigente primero. Una hora en la que un día no
  tiene atención DEBE decir "Sin atención".
- **FR-013** (RF11 / CU-09): Cada cita DEBE mostrar hora, nombre del estudiante y estado; al
  seleccionarla, su código, código del estudiante, motivo (solo en Programadas o Atendidas), avisos de
  "Atrasada" o "Registro tardío" y las acciones disponibles.
- **FR-014** (RF11 / CU-09): Las acciones, sus plazos y la lista "Pacientes en espera" NO cambian.
- **FR-015** (RF11 / CU-09; RNF06): El calendario DEBE distinguir libre, con cita y cerrado sin
  depender solo del color, y poder usarse con teclado y desde 375 px.

**Asistente virtual (CU-19)**

- **FR-016** (RF25 / CU-19): El estudiante DEBE ver en todas sus páginas un botón flotante en la
  esquina inferior derecha que abre el asistente en una ventana sobre la página, sin perder lo que
  estaba haciendo. El botón no DEBE tapar controles de la página. La ventana se puede cerrar y usar
  con teclado. Médicos y administradores no lo ven ni pueden usarlo.
- **FR-017** (RF25 / CU-19): El asistente DEBE responder en español sobre cómo reservar, cancelar y
  reprogramar, horarios y lugar de atención, reglamento (tolerancia, cancelaciones, inasistencias y
  suspensión) y dónde encontrar cada función, usando solo información oficial del sistema.
- **FR-017a** (RF25 / CU-19): La información oficial DEBE ser un contenido único dentro del sistema
  con: cómo reservar, cancelar y reprogramar (con menos de 24 horas de anticipación se puede, pero
  queda registrado como cancelación o cambio tardío); el mismo reglamento que ve el estudiante y el
  límite informativo de 2 cancelaciones por ciclo; las especialidades con sus días y horarios; la atención
  presencial (lunes a viernes de 07:30 a 16:30, Pabellón de Bienestar, Ciudad Universitaria); el aviso
  del Tópico de Urgencias; y dónde está cada función del estudiante.
- **FR-018** (RF25 / CU-19): Cuando no tenga la respuesta, DEBE decirlo y remitir a la oficina de
  Bienestar Universitario o a la Mesa de Partes Virtual. No DEBE dar consejo médico.
- **FR-019** (RF25 / CU-19; RNF05): El asistente NO DEBE tener acceso a citas, historiales, recetas,
  penalidades ni datos de ningún usuario; solo recibe lo que el estudiante escribe y la información
  oficial.
- **FR-019a** (RF25 / CU-19; RNF05): Si la pregunta contiene un correo electrónico o un número de 8 o
  más dígitos (DNI, código de estudiante o teléfono), el sistema NO DEBE enviarla al asistente; DEBE
  pedir que se borre el dato, conservando lo escrito. Ese intento no cuenta en el límite diario.
- **FR-019b** (RF25 / CU-19; RNF05): El texto de las preguntas y respuestas NO DEBE guardarse ni
  escribirse en los registros del sistema, ni activarse en el servicio de inteligencia artificial una
  función que lo almacene. Los datos que FR-019a no detecta (nombres, síntomas escritos con palabras)
  quedan cubiertos solo por el aviso de FR-020; es un riesgo aceptado.
- **FR-020** (RF25 / CU-19; RNF05): Antes de la primera pregunta DEBE mostrar el aviso de uso: es una
  inteligencia artificial, puede equivocarse y no se deben escribir datos personales ni de salud.
- **FR-021** (RF25 / CU-19; RNF05): Las conversaciones NO DEBEN guardarse; se pierden al recargar o
  cerrar sesión. Solo se conserva cuántas preguntas hizo cada estudiante en el día.
- **FR-022** (RF25 / CU-19): Cada pregunta DEBE tener como máximo 300 caracteres y cada estudiante
  puede hacer 20 al día, para que uno solo no agote el cupo de todos. La cuenta se reinicia a las 00:00
  de Lima y solo incluye las preguntas que reciben respuesta.
- **FR-023** (RF25 / CU-19): El asistente DEBE funcionar sin costo. Si el cupo gratuito se agota o el
  servicio falla, DEBE informar que no está disponible por el momento, sin afectar otras funciones.
- **FR-024** (RF25 / CU-19): El asistente real DEBE usarse en el sitio publicado y activarse por
  configuración. En desarrollo y pruebas DEBE responder en modo simulado: un texto fijo que empieza con
  "Modo simulado:", sin consultar ningún servicio externo.

### Entidades clave

- **Uso del asistente**: estudiante, día y número de preguntas. No guarda el texto.

## Criterios de éxito *(obligatorio)*

- **SC-001**: Un estudiante completa una reserva en 3 pasos y en menos de 2 minutos, viendo siempre un
  solo paso.
- **SC-002**: El 100 % de las acciones rápidas del estudiante abre una página que funciona.
- **SC-003**: Desde cualquier página, un administrador llega a cualquier función con 1 clic en
  computadora y con 2 toques en celular (abrir el menú y elegir).
- **SC-004**: Un médico identifica sus citas de la semana, con día y hora, sin abrir ningún día.
- **SC-005**: De las 15 preguntas frecuentes de [assistant-test-questions.md](./assistant-test-questions.md),
  el asistente real responde correctamente al menos 13.
- **SC-006**: Las 10 preguntas del mismo archivo que debe rechazar (datos personales, consejo médico u
  otros temas) son rechazadas las 10.
- **SC-007**: El 95 % de las respuestas del asistente llega en menos de 10 segundos.
- **SC-008**: Las pantallas nuevas se usan de 375 px a 1440 px sin desplazamiento horizontal y solo
  con teclado.

## Supuestos

- Se reutilizan las funciones existentes; esta feature cambia cómo se presentan y añade el asistente.
- El asistente tiene en cuenta los mensajes anteriores de la conversación abierta, para entender
  preguntas de seguimiento.
- Según la documentación de la plataforma (consultada el 2026-12-10), su servicio de inteligencia
  artificial no almacena por defecto lo que recibe ni lo usa para entrenar modelos.
- El asistente usa el cupo gratuito de inteligencia artificial de la misma plataforma donde se
  despliega el sistema; no se contrata ningún servicio de pago.
- Los límites de 300 caracteres y 20 preguntas diarias son valores iniciales y pueden ajustarse.
- El despliegue en producción no forma parte de esta feature.
