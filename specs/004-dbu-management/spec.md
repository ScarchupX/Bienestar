# Especificación de feature: Gestión administrativa de la DBU: penalidades, notificaciones, farmacia y reportes

**Rama de la feature**: `004-dbu-management`

**Creada**: 2026-12-08

**Estado**: Aprobada (2026-12-08)

**Entrada**: Feature 004 del "Sistema Web de Gestión de Citas de Bienestar Universitario UNSCH".
Fuente de verdad: `docs/contexto/requisitos.md` (CU-10, CU-11, CU-16, CU-18; RN03–RN05, RN09, RN12) y
la pantalla `docs/contexto/ui/05-panel-admin-farmacia.png`. Requisitos: RF13, RF14, RF15, RF22, RF24.

**Qué y por qué**: la DBU necesita reducir las inasistencias, recordar las citas a tiempo, controlar el
inventario de medicamentos y presentar reportes al Vicerrectorado.

## Clarificaciones (Clarifications)

### Session 2026-12-08

- Q: ¿Qué debe hacer el sistema con una cita sin llegada ni consulta cuando vence el plazo de registro tardío? → A: La marca "Inasistencia" automáticamente, pero no cuenta para la penalidad hasta que el administrador la confirme (FR-001, FR-001a).
- Q: ¿Cuánto de una receta puede ver el administrador para dispensarla? → A: Solo con el código exacto de la receta: estudiante, médico y medicamentos, sin diagnóstico ni listados de recetas (FR-019, FR-026). Ampliada tras el checklist: también el código del estudiante.
- Q: ¿Durante cuánto tiempo se acumulan las inasistencias que sancionan? → A: Dentro del mismo ciclo académico; el contador vuelve a cero en cada semestre (FR-002).
- Q: ¿Qué hacemos con el filtro "por tipo", que solo tiene un valor posible? → A: Se quita; queda solo el filtro por estado (FR-003, FR-006).
- Q: ¿Puede el administrador justificar una sola inasistencia, antes de que sancione? → A: Sí, con motivo, cualquier inasistencia que aún no haya originado una penalidad; deja de contar (FR-001a).

Decisiones tras revisar `checklists/sanctions-privacy.md`:

- Q: Si los códigos de receta son correlativos, ¿qué se exige para abrir una al dispensar? → A: El código de la receta y el del estudiante, que deben coincidir (FR-019).
- Q: ¿Qué hacemos con el diagnóstico en la receta impresa? → A: Se quita del impreso (FR-019c).
- Q: ¿Cómo se trata la especialidad junto al nombre del estudiante? → A: Solo en pantalla; nunca en CSV ni impresos (FR-025).
- Q: ¿Quién ve el motivo escrito al justificar o revocar? → A: Solo los administradores (FR-007a).

Decisiones del plan confirmadas antes de implementar:

- Q: ¿Cuánto dura una penalidad encadenada y qué fecha de fin ve el estudiante? → A: 30 días exactos desde que termina la anterior; ve el fin de la última (FR-003).
- Q: ¿Qué pasa al deshacer una falta cuya penalidad ya está Cumplida o Revocada? → A: Esa penalidad no cambia (FR-005).
- Q: ¿Se envía tarde un recordatorio si la tarea programada falló más de una hora? → A: No; se pierde (FR-010).
- Q: ¿El saldo del kardex incluye lo vencido que no se dio de baja? → A: Sí; es el total de existencias (FR-020, SC-006).
- Q: ¿Cuándo vence un lote? → A: Al terminar su día de vencimiento, hora de Lima (FR-016).

Decisiones tras el análisis de consistencia (`/speckit.analyze`):

- Q: ¿Generan inasistencia las citas anteriores a la instalación? → A: No; solo las que empiezan después. Las anteriores sin registro siguen como "Pendiente de registro" (FR-001).
- Q: ¿Cómo ve el estudiante que su falta fue justificada o perdonada? → A: Con la etiqueta "Inasistencia justificada" en "Mis Citas", sin el motivo (FR-007a).
- Q: ¿Qué fecha y qué categorías usan los reportes? → A: Citas e inasistencias, la fecha de la cita; penalidades, su fecha de inicio; consumo, la fecha del movimiento (FR-022, FR-023).
- Q: ¿Qué pasa si dos administradores editan a la vez un medicamento? → A: El segundo no guarda y se le avisa que recargue (FR-015).
- Q: ¿Hay stock mínimo cuando el disponible es igual al mínimo? → A: Sí, también en el aviso al médico; modifica FR-021 de la feature 003 (FR-017).
- Q: Si el médico deshace y vuelve a marcar una falta justificada o perdonada, ¿vuelve a contar? → A: No; la decisión del administrador es definitiva (FR-005, FR-007a).
- Q: ¿Quién consta como autor de la creación y del cumplimiento de una penalidad? → A: El Sistema; se guarda la fecha de ambos (FR-008).
- Q: ¿Cómo lleva el CSV de inasistencias los mismos totales que la pantalla? → A: Con un bloque de totales antes del padrón (FR-024, SC-007).
- Q: ¿Un lote vencido cuenta como alerta? → A: Sí, mientras tenga existencias (FR-017).
- Q: ¿Qué fecha de fin de una penalidad se muestra? → A: El último día completo de suspensión (FR-002).
- Q: ¿Se avisa un cambio solo de consultorio? → A: No (FR-009).
- Q: ¿Qué respuesta recibe quien pide algo ajeno? → A: La misma que si no existiera; "acceso denegado" es para operaciones de otro rol (SC-009).
- Q: ¿Qué accesos denegados se auditan? → A: Los intentos de abrir o dispensar una receta (FR-026).

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia de usuario 1 - Sancionar automáticamente las inasistencias (Prioridad: P1)

Cuando un estudiante acumula 2 inasistencias injustificadas, el sistema crea sin intervención de nadie
una penalidad que suspende sus reservas por 30 días calendario. Cuando el plazo termina, la penalidad
pasa a "Cumplida" y el estudiante vuelve a reservar.
Trazabilidad: **RF14, RF15 / CU-10; RN03, RN04, RN06**.

**Por qué esta prioridad**: es la medida directa para reducir las inasistencias y hoy no se aplica.

**Prueba independiente**: con un estudiante de demostración que tenga 1 inasistencia, marcar la
segunda, comprobar que se crea la penalidad y que no puede reservar; simular el fin del plazo y
comprobar que figura como Cumplida y puede reservar.

**Escenarios de aceptación**:

1. **Dado** un estudiante con 1 inasistencia computable, **Cuando** se registra una segunda del mismo
   ciclo académico, **Entonces** se crea una penalidad Activa de 30 días con las 2 citas que la
   originaron, y el estudiante no puede reservar ni reprogramar en ninguna especialidad.
2. **Dado** un estudiante con 1 sola inasistencia computable, **Cuando** se registra, **Entonces** no
   se crea penalidad.
3. **Dado** una inasistencia que ya originó una penalidad, **Cuando** el estudiante falta de nuevo una
   vez, **Entonces** no se crea otra: las faltas ya sancionadas no vuelven a contar.
4. **Dado** una cita Programada posterior a la instalación, sin llegada ni consulta, **Cuando** vence el plazo de registro tardío
   (3 días calendario), **Entonces** el sistema la marca como Inasistencia "por confirmar", que
   todavía no cuenta para la penalidad.
5. **Dado** una inasistencia que originó una penalidad, **Cuando** el médico la deshace el mismo día
   en que la marcó, **Entonces** la penalidad queda Revocada automáticamente con ese motivo y la otra
   falta vuelve a contar.
6. **Dado** una penalidad Activa cuya fecha de fin ya pasó, **Cuando** el sistema la revisa,
   **Entonces** pasa a Cumplida sin intervención.

---

### Historia de usuario 2 - Revisar y revocar penalidades (Prioridad: P1)

El administrador ve las penalidades con sus totales, las filtra por estado y, ante una justificación
documentada, revoca una con su motivo.
Trazabilidad: **RF15 / CU-10; RN09**.

**Por qué esta prioridad**: una sanción automática sin vía de corrección dejaría a estudiantes
bloqueados injustamente.

**Prueba independiente**: con penalidades de demostración en los tres estados, comprobar los totales y
el filtro, revocar una Activa y verificar que ese estudiante vuelve a reservar.

**Escenarios de aceptación**:

1. **Dado** un administrador, **Cuando** abre la sección de penalidades, **Entonces** ve las tarjetas
   Total, Activas, Cumplidas y Revocadas y una tarjeta por penalidad con estudiante (nombre y código),
   citas de origen (código, especialidad y fecha), motivo, días de suspensión, inicio, fin y estado.
2. **Dado** la lista, **Cuando** filtra por estado, **Entonces** ve solo las coincidentes;
   sin coincidencias, ve un mensaje que lo explica.
3. **Dado** una penalidad Activa, **Cuando** pulsa "Revocar penalidad", **Entonces** se abre un modal
   de confirmación que exige el motivo de la justificación.
4. **Dado** el modal, **Cuando** confirma sin motivo, **Entonces** no se revoca y se indica que es
   obligatorio; **Cuando** lo cierra, nada cambia.
5. **Dado** el motivo escrito, **Cuando** confirma, **Entonces** la penalidad queda Revocada con
   motivo, autor y fecha, las faltas de origen quedan perdonadas y el estudiante puede reservar de
   inmediato.
6. **Dado** una penalidad Cumplida o Revocada, **Cuando** se muestra, **Entonces** no ofrece revocar.
7. **Dado** un estudiante o un médico, **Cuando** intenta ver la sección o revocar, **Entonces**
   recibe acceso denegado.
8. **Dado** una inasistencia por confirmar, **Cuando** el administrador la confirma, **Entonces** pasa
   a ser computable y, si es la segunda, se crea la penalidad.
9. **Dado** una inasistencia por confirmar o computable que no originó penalidad, **Cuando** el
   administrador la justifica con un motivo, **Entonces** nunca cuenta y sale de la lista.

---

### Historia de usuario 3 - Recibir avisos de mis citas y sanciones (Prioridad: P1)

El estudiante recibe un aviso al reservar, cancelar o reprogramar, un recordatorio 24 horas antes y un
aviso si es sancionado. Los ve en la campana de la aplicación y, si el envío está habilitado, también
en su correo.
Trazabilidad: **RF13 / CU-11**.

**Por qué esta prioridad**: el recordatorio es la otra medida directa contra las inasistencias.

**Prueba independiente**: reservar, reprogramar y cancelar una cita y revisar la campana y la bandeja
de correo simulada; adelantar una cita a menos de 24 horas y comprobar un único recordatorio.

**Escenarios de aceptación**:

1. **Dado** un estudiante, **Cuando** reserva, cancela o reprograma una cita, **Entonces** recibe una
   notificación con paciente, médico, especialidad, fecha, hora y consultorio.
2. **Dado** una cita que la DBU dejó en "Reprogramación requerida", **Cuando** ocurre, **Entonces** el
   estudiante recibe el aviso con el motivo.
3. **Dado** una cita Programada reservada con más de 24 horas, **Cuando** faltan 24 horas,
   **Entonces** recibe un solo recordatorio; si la canceló antes, ninguno.
4. **Dado** una penalidad recién creada o revocada, **Cuando** ocurre, **Entonces** el estudiante
   recibe el aviso con los días y la fecha de fin, o con la revocación.
5. **Dado** notificaciones sin leer, **Cuando** mira la barra superior, **Entonces** la campana
   muestra su número; al abrirla ve la bandeja, de la más reciente a la más antigua, distinguiendo
   leídas y no leídas.
6. **Dado** la bandeja, **Cuando** abre una notificación o elige "Marcar todas como leídas",
   **Entonces** el contador se actualiza.
7. **Dado** el envío habilitado y la preferencia de correo activa para ese tipo, **Cuando** se genera
   una notificación, **Entonces** además se envía por correo; con la preferencia desactivada, solo
   queda en la aplicación.
8. **Dado** un correo vacío, no válido o un envío que falla, **Cuando** ocurre, **Entonces** se
   registra el error, la operación que originó el aviso se completa igual, la notificación queda en la
   aplicación y el administrador recibe una alerta.
9. **Dado** un usuario, **Cuando** intenta ver o marcar notificaciones de otro, **Entonces** recibe la
   misma respuesta que si no existieran y nada cambia.

---

### Historia de usuario 4 - Controlar el inventario de la farmacia (Prioridad: P2)

El administrador mantiene el catálogo, registra el ingreso de lotes y ve qué medicamentos están bajo
el mínimo o por vencer, con el kardex de cada movimiento.
Trazabilidad: **RF24 / CU-18; RN12**.

**Por qué esta prioridad**: evita quiebres de stock y vencimientos, y es la base de la dispensación.

**Prueba independiente**: crear un medicamento, ingresar dos lotes (uno que venza en 60 días), ver
las alertas y el kardex y dar de baja un lote.

**Escenarios de aceptación**:

1. **Dado** la sección de farmacia, **Cuando** se muestra, **Entonces** cada medicamento presenta
   código, nombre, presentación, stock disponible, stock mínimo y sus lotes con número, cantidad y
   fecha de vencimiento.
2. **Dado** un medicamento cuyo stock disponible es igual o menor que su mínimo, **Cuando** se
   muestra, **Entonces** tiene alerta de stock mínimo.
3. **Dado** un lote con existencias que vence en menos de 90 días, **Cuando** se muestra, **Entonces**
   tiene alerta de vencimiento próximo; ya vencido, figura como "Vencido" y no suma al stock
   disponible.
4. **Dado** un medicamento, **Cuando** registra el ingreso de un lote con número, cantidad y fecha de
   vencimiento futura, **Entonces** el stock aumenta y queda el movimiento en el kardex.
5. **Dado** un lote con existencias, **Cuando** lo da de baja indicando el motivo, **Entonces** sus
   existencias salen del stock y queda el movimiento.
6. **Dado** el kardex de un medicamento, **Cuando** se consulta, **Entonces** muestra cada movimiento
   con fecha, tipo, lote, cantidad, saldo, referencia y autor, y puede descargarse en CSV.

---

### Historia de usuario 5 - Dispensar una receta (Prioridad: P2)

El administrador busca la receta que presenta el estudiante por su código y registra lo entregado,
que se descuenta del stock.
Trazabilidad: **RF24 / CU-18; RF23 / CU-17**.

**Por qué esta prioridad**: sin ella el stock registrado deja de ser real, pero requiere el
inventario.

**Prueba independiente**: dispensar parcialmente una receta de demostración, completar la entrega e
intentar dispensar de más y una receta anulada.

**Escenarios de aceptación**:

1. **Dado** el código exacto de una receta vigente y el código de su estudiante, **Cuando** el
   administrador la busca, **Entonces** ve código, fecha, estudiante (nombre y código), médico y, por ítem, medicamento, cantidad recetada,
   entregada y pendiente. No ve diagnóstico ni otro dato clínico.
2. **Dado** una receta con ítems pendientes y stock, **Cuando** registra las cantidades entregadas,
   **Entonces** se descuentan primero de los lotes que vencen antes, nunca de los vencidos, y queda
   cada movimiento en el kardex.
3. **Dado** una entrega parcial, **Cuando** vuelve a abrir la receta, **Entonces** figura "Dispensada
   parcialmente" y solo admite lo pendiente; completa, figura "Dispensada".
4. **Dado** una cantidad mayor que la pendiente o que el stock disponible, **Cuando** confirma,
   **Entonces** no se registra nada y se indica el ítem.
5. **Dado** una receta anulada, **Cuando** la busca con ambos códigos, **Entonces** no puede
   dispensarse y se indica el porqué.
6. **Dado** un código de receta inexistente o que no corresponde al del estudiante, **Cuando** la
   busca, **Entonces** ve el mismo mensaje "No se encontró una receta con esos datos".

---

### Historia de usuario 6 - Ver el panel de control administrativo (Prioridad: P2)

El administrador ve de un vistazo la población estudiantil, el cuerpo médico, la demanda del día y las
alertas de farmacia.
Trazabilidad: **RF22 / CU-16; RF24 / CU-18; RN12**.

**Por qué esta prioridad**: orienta el trabajo diario, aunque cada dato puede consultarse en su
sección.

**Prueba independiente**: comparar las cuatro tarjetas con los usuarios, las citas de hoy y las
alertas de farmacia.

**Escenarios de aceptación**:

1. **Dado** un administrador, **Cuando** abre "Panel Administrativo", **Entonces** ve las tarjetas
   Población estudiantil (estudiantes activos), Cuerpo médico activo (médicos activos y cuántos
   atienden hoy), Demanda del día (citas de hoy, atendidas y pendientes) y Alertas de farmacia
   (medicamentos en alerta).
2. **Dado** la tarjeta de alertas, **Cuando** elige "Ver ítems", **Entonces** llega a la farmacia con
   los medicamentos en alerta.
3. **Dado** la página, **Cuando** se muestra, **Entonces** incluye las secciones de penalidades,
   farmacia y reportes junto a las ya existentes, cada una con enlace directo y en el índice.
4. **Dado** que se registraron envíos de correo fallidos, **Cuando** el administrador abre la campana,
   **Entonces** ve la alerta con el destinatario, el tipo de aviso y el error.

---

### Historia de usuario 7 - Generar reportes (Prioridad: P3)

El administrador genera reportes de citas, de inasistencias y sanciones y de consumo de medicamentos,
los ve con gráficos simples, los exporta en CSV y los imprime para el Vicerrectorado.
Trazabilidad: **RF22 / CU-16**.

**Por qué esta prioridad**: sirve a la rendición de cuentas y necesita los datos de las historias
anteriores.

**Prueba independiente**: generar los tres reportes de un periodo con datos de demostración, comparar
totales, exportar e imprimir.

**Escenarios de aceptación**:

1. **Dado** el reporte de citas, **Cuando** elige periodo y, si quiere, especialidad, médico y estado,
   **Entonces** ve los totales por estado, especialidad y médico, un gráfico simple y el detalle.
2. **Dado** el reporte de inasistencias y sanciones, **Cuando** elige el periodo, **Entonces** ve las
   inasistencias, las penalidades por estado y el padrón de estudiantes sancionados.
3. **Dado** el reporte de consumo, **Cuando** elige el periodo, **Entonces** ve las unidades
   dispensadas y dadas de baja por medicamento.
4. **Dado** un reporte en pantalla, **Cuando** elige "Exportar CSV", **Entonces** descarga las mismas
   filas y filtros, legibles con tildes en una hoja de cálculo, sin asociar estudiantes con
   especialidades (FR-025).
5. **Dado** un reporte, **Cuando** elige la versión imprimible, **Entonces** obtiene un documento con
   título, periodo, filtros, fecha y autor de generación, totales, gráfico y tabla.
6. **Dado** un periodo sin datos, **Cuando** genera, **Entonces** ve totales en cero y un mensaje.
7. **Dado** una fecha final anterior a la inicial o un rango de más de un año, **Cuando** genera,
   **Entonces** se rechaza indicando el campo.

---

### Casos límite (Edge Cases)

- Dos inasistencias computables a la vez (marca del médico y confirmación del administrador): se crea
  una sola penalidad.
- Inasistencia que otro administrador ya resolvió, o que acaba de originar una penalidad: se avisa y no
  cambia; si ya sancionó, se corrige revocando la penalidad.
- Una falta de julio y otra de agosto: son de ciclos distintos y no sancionan.
- La segunda falta del ciclo se confirma cuando el ciclo ya terminó: sanciona igual, porque cuenta la
  fecha de la cita.
- Segunda pareja de faltas con una penalidad aún Activa: la nueva empieza al terminar la anterior.
- Se revoca una penalidad que tiene otra encadenada: la siguiente conserva sus fechas.
- Se revoca la penalidad que otro administrador ya revocó o que acaba de vencer: se avisa y no cambia.
- Citas que ya tenía el sancionado: se conservan; puede asistir o cancelarlas (feature 002, FR-022).
- Citas en "Reprogramación requerida" o canceladas: nunca cuentan como inasistencia.
- Cita anterior a la instalación: no genera falta aunque la marque el médico dentro del plazo; pasado
  el plazo sin registro, queda como "Pendiente de registro".
- Dos administradores editan el mismo medicamento: se guarda el primero; el segundo recibe aviso y no
  sobrescribe nada.
- El médico deshace y vuelve a marcar una falta justificada o perdonada: sigue sin contar.
- Cancelaciones tardías o sobre el límite de RN05: no generan penalidad.
- El proceso programado no corre o corre dos veces: al reanudarse no duplica recordatorios,
  inasistencias ni penalidades, y no envía recordatorios de citas ya empezadas.
- Dos dispensaciones simultáneas del mismo lote: el stock nunca queda negativo.
- Doble pulsación al dispensar o ingresar un lote: un solo movimiento.
- Mismo número de lote ingresado otra vez para un medicamento: se suma si la fecha de vencimiento
  coincide; si no, se rechaza.
- Un lote vence entre la búsqueda y la confirmación de la entrega: no se usa.
- Lote que vence en exactamente 90 días: no alerta; en 89, sí.
- Textos de un reporte que empiezan como fórmula: el CSV no debe ejecutarlos al abrirse.
- Pantalla de 375 px: tarjetas, tablas y gráficos se reordenan sin desbordar la página.

## Requisitos (Requirements) *(obligatorio)*

### Requisitos funcionales (Functional Requirements)

**Inasistencias y penalidades (CU-10)**

- **FR-001** (RF14 / CU-10; RN06): El sistema DEBE marcar como Inasistencia, con autor "Sistema", toda
  cita Programada sin llegada ni consulta cuando venza el plazo de registro tardío de la feature 003
  (23:59 del tercer día calendario posterior a la cita). Queda "por confirmar" y no es computable.
  Reemplaza la regla de la feature 003 que permitía al médico marcar la inasistencia pasado ese plazo:
  desde entonces solo la marca el Sistema. El médico no puede deshacer una marca del Sistema; si no
  corresponde, el administrador la justifica (FR-001a). Solo las citas que empiezan después de instalar
  esta feature generan una inasistencia sujeta a control, la marque el médico o el Sistema; el Sistema
  no marca las anteriores, que sin registro siguen como "Pendiente de registro".
- **FR-001a** (RF14 / CU-10; RN09): La sección de penalidades DEBE listar las inasistencias que no
  originaron una penalidad ni fueron justificadas: las por confirmar, las computables del ciclo en
  curso y las computables de un ciclo anterior mientras el estudiante tenga otra por confirmar de ese
  ciclo (estudiante, cita, especialidad, médico, fecha y situación). El administrador DEBE poder
  confirmar una por confirmar, que pasa a ser computable, y justificar cualquiera de la lista con motivo
  obligatorio (10 a 500 caracteres): la cita sigue como Inasistencia, pero nunca cuenta. Se registran
  autor y fecha. Las inasistencias que marca el médico no requieren confirmación. El plazo de 48 horas
  de RN09 lo verifica la DBU; el sistema no bloquea por fecha.
- **FR-002** (RF15 / CU-10; RN03, RN04): Al acumular 2 inasistencias computables de un mismo ciclo académico
  (semestre I de enero a julio y II de agosto a diciembre, según la fecha de cada cita), el sistema DEBE
  crear automáticamente una penalidad Activa por 30 días calendario que impide reservar y reprogramar
  en todas las especialidades. Es computable la inasistencia marcada por el médico, o confirmada por el
  administrador, que no fue deshecha, justificada ni perdonada y que no originó ya otra penalidad. La penalidad
  rige desde su inicio; los 30 días se cuentan desde el día siguiente (hora de Lima) y vence a las 23:59
  del trigésimo. La fecha de fin que se muestra es ese trigésimo día.
- **FR-003** (RF15 / CU-10): Cada penalidad DEBE conservar estudiante, motivo, citas de origen,
  días, fechas de inicio y fin y estado (Activa, Cumplida, Revocada). La única causa es la
  acumulación de inasistencias, por lo que no hay tipos. Una penalidad creada mientras otra está vigente empieza al terminar esta y dura
  30 días exactos; el estudiante ve como fecha de fin la de la última.
- **FR-004** (RF15 / CU-10): Las penalidades Activas cuya fecha de fin pasó DEBEN pasar a Cumplida
  automáticamente.
- **FR-005** (RF14 / CU-10; RN09): Si se deshace una inasistencia que originó una penalidad, esta DEBE
  quedar Revocada automáticamente y la otra falta vuelve a ser computable, solo si está Activa; una
  penalidad Cumplida o Revocada no cambia, y una cuyo fin ya pasó se trata como Cumplida. La penalidad
  revocada conserva sus citas de origen. Una falta justificada o perdonada sigue así aunque el médico la
  deshaga y la vuelva a marcar.
- **FR-006** (RF15 / CU-10): La sección de penalidades DEBE mostrar las tarjetas Total, Activas,
  Cumplidas y Revocadas, filtro por estado y una tarjeta por penalidad con los datos de la
  historia 2, de la más reciente a la más antigua y de 10 en 10.
- **FR-007** (RF15 / CU-10; RN09): El administrador DEBE poder revocar una penalidad Activa mediante un
  modal de confirmación con motivo obligatorio (10 a 500 caracteres) que documente la justificación. Se
  registran motivo, autor y fecha, y las faltas de origen quedan perdonadas. El plazo de 48 horas para
  presentar el sustento (RN09) lo verifica la DBU; el sistema no bloquea la revocación por fecha.
- **FR-007a** (RF15 / CU-10; RN09; RNF05): El motivo escrito al justificar o revocar solo lo ven los
  administradores. NO DEBE incluirse en avisos, correos, reportes, CSV ni impresos; el estudiante solo
  ve que la falta fue justificada o la penalidad revocada. En "Mis Citas", una falta justificada, o
  perdonada al revocar su penalidad, muestra "Inasistencia justificada" mientras la cita siga como
  Inasistencia.
- **FR-008** (RF14, RF15 / CU-10): Ninguna penalidad ni inasistencia se elimina; creación, cumplimiento
  y revocación quedan registrados con fecha y autor; el autor de la creación y del cumplimiento es el
  Sistema. Justificar una falta confirmada conserva quién la confirmó y cuándo.

**Notificaciones (CU-11)**

- **FR-009** (RF13 / CU-11): DEBE generarse una notificación al estudiante al reservar, cancelar y
  reprogramar (incluida la "Reprogramación requerida" y la cancelación originada por la DBU), con
  paciente, médico, especialidad, fecha, hora y consultorio. Un cambio solo de consultorio no genera
  aviso; el recordatorio lleva el consultorio vigente al enviarse.
- **FR-010** (RF13 / CU-11): DEBE enviarse un único recordatorio por cada horario de una cita
  Programada, entre 24 y 23 horas antes de su inicio. No se envía si la cita se reservó o reprogramó
  con menos de 24 horas. Si el proceso programado no corre durante esa ventana, el recordatorio no se
  envía después.
- **FR-011** (RF13 / CU-11; RF15): DEBE notificarse la creación y la revocación de una penalidad, sin
  datos clínicos.
- **FR-012** (RF13 / CU-11): La campana DEBE mostrar el número de no leídas y una bandeja con las
  notificaciones propias, de la más reciente a la más antigua, distinguiendo leídas y no leídas, con
  "Marcar todas como leídas". Reemplaza el estado vacío de la feature 001 (FR-014), que se mantiene
  cuando no hay notificaciones.
- **FR-013** (RF13 / CU-11): Cuando el envío de correo esté habilitado, cada notificación DEBE enviarse
  además por correo según la preferencia del usuario para su tipo (feature 001). Si no está habilitado,
  el correo queda en la bandeja de correo simulada.
- **FR-014** (RF13 / CU-11): Cada envío DEBE registrar asunto, mensaje, fecha, canal y estado. Si el
  correo está vacío, no es válido o el envío falla, se registra el error y se alerta a los
  administradores en su campana. El fallo NO DEBE impedir ni revertir la operación que originó el aviso.

**Farmacia (CU-18)**

- **FR-015** (RF24 / CU-18): El administrador DEBE poder consultar, buscar, crear y editar medicamentos
  con código único, nombre, presentación y stock mínimo. Si otro administrador lo editó desde que se
  abrió, la edición no se guarda y se pide recargar.
- **FR-016** (RF24 / CU-18): Cada medicamento DEBE admitir varios lotes con número, existencias y fecha
  de vencimiento; vence al terminar ese día (hora de Lima). Las existencias solo cambian mediante
  movimientos y el stock disponible es la suma de las de lotes no vencidos. Las existencias actuales pasan a ser un lote inicial.
- **FR-017** (RF24 / CU-18; RN12): DEBE alertar stock mínimo (disponible igual o menor que el mínimo)
  y vencimiento próximo (lote con existencias que vence en menos de 90 días), distinguibles por texto
  además del color, y señalar los lotes vencidos; un lote vencido con existencias también es una alerta. El mismo criterio de stock mínimo rige el aviso al
  médico al recetar (modifica FR-021 de la feature 003).
- **FR-018** (RF24 / CU-18): El administrador DEBE poder registrar el ingreso de un lote (cantidad
  entera positiva y vencimiento futuro) y dar de baja las existencias de un lote con motivo
  obligatorio.
- **FR-019** (RF24 / CU-18): El administrador DEBE poder dispensar una receta vigente que abre con
  su código exacto y el código del estudiante (sin listados ni búsqueda de recetas), total o parcialmente, sin exceder lo pendiente ni el stock disponible. Se descuenta
  primero el lote no vencido que vence antes. La entrega es todo o nada. Si los dos códigos
  no corresponden a una receta, la respuesta es la misma exista o no la receta.
- **FR-019a** (RF23, RF24 / CU-17, CU-18): La receta DEBE mostrar su estado de entrega (Pendiente,
  Dispensada parcialmente, Dispensada) también al estudiante. Una receta con entregas NO DEBE poder
  anularse (restringe FR-022b de la feature 003).
- **FR-019b** (RF24 / CU-18; RN12): Con varios lotes, la regla de la feature 003 (FR-021) se aplica
  así: no puede recetarse un medicamento cuyas existencias estén todas vencidas.
- **FR-019c** (RF23 / CU-17; RNF05): La vista imprimible de la receta, principal o complementaria, NO
  DEBE mostrar el diagnóstico (modifica FR-023 de la feature 003). Las recetas ya emitidas se imprimen
  igual, sin diagnóstico.
- **FR-020** (RF24 / CU-18): Cada ingreso, dispensación y baja DEBE quedar en el kardex con fecha,
  tipo, medicamento, lote, cantidad, saldo, referencia (receta o motivo) y autor. El saldo son las
  existencias totales del medicamento, incluidas las vencidas que no se dieron de baja. Los movimientos no se
  editan ni borran. El kardex puede exportarse en CSV.

**Panel de control**

- **FR-021** (RF22 / CU-16; RF24 / CU-18): El "Panel Administrativo" DEBE mostrar las cuatro tarjetas
  de la historia 6 con datos vigentes del día en hora de Lima, y añadir las secciones de penalidades,
  farmacia y reportes sin mover las existentes (feature 001, FR-028a).

**Reportes (CU-16)**

- **FR-022** (RF22 / CU-16): DEBE generar el reporte de citas con periodo obligatorio (por defecto, el
  mes en curso; máximo un año) y filtros por especialidad, médico y estado. El periodo se aplica a la
  fecha de la cita.
- **FR-023** (RF22 / CU-16): DEBE generar el reporte de inasistencias y sanciones y el de consumo de
  medicamentos por periodo, con el contenido de la historia 7:
  - Inasistencias: citas en Inasistencia con fecha de cita en el periodo, separadas en por confirmar,
    computable, justificada (incluye perdonada) y sin control (anteriores a la instalación). Las
    deshechas no cuentan.
  - Penalidades: las que inician en el periodo, con su estado actual; el padrón tiene una fila por
    penalidad e indica el total de estudiantes distintos.
  - Consumo: movimientos de dispensación y baja con fecha en el periodo.
- **FR-024** (RF22 / CU-16): Cada reporte DEBE verse en pantalla con totales, un gráfico simple y una
  tabla (el gráfico no es la única forma de leer el dato), exportarse en CSV y tener versión
  imprimible. El CSV de inasistencias y sanciones lleva además los totales antes del padrón.
- **FR-025** (RF22 / CU-16; RNF05): Los reportes NO DEBEN incluir motivo de consulta, síntomas,
  diagnósticos ni otro dato clínico. Los CSV y las versiones imprimibles NO DEBEN asociar a un
  estudiante identificado con una especialidad: el padrón de sancionados la omite y el detalle de citas
  no lleva nombre ni código de estudiante. En pantalla, las listas de faltas y penalidades sí muestran
  la especialidad.

**Permisos, privacidad y plazos**

- **FR-026** (RF03 / CU-03; RNF04, RNF05): El sistema DEBE aplicar en cada operación esta matriz:

  | Operación | Estudiante | Médico | Administrador |
  |---|---|---|---|
  | Ver el panel, reportes, farmacia y kardex | No | No | Sí |
  | Ver todas las penalidades y revocarlas | No | No | Sí |
  | Confirmar o justificar inasistencias | No | No | Sí |
  | Ver la propia penalidad (motivo y fin) | Sí | No | — |
  | Ver y marcar notificaciones | Solo las propias | Solo las propias | Solo las propias |
  | Gestionar catálogo, lotes y bajas | No | No | Sí |
  | Abrir una receta (dos códigos) y dispensarla | No | No | Sí, sin datos clínicos |

  La última fila amplía la matriz de la feature 003 (FR-033): el administrador sigue sin ver
  historiales, consultas ni diagnósticos. Cada apertura de una receta por el administrador y cada
  intento denegado de abrirla o dispensarla quedan registrados (feature 003, FR-029).
- **FR-027** (RF13–RF15, RF22, RF24): Todos los plazos y fechas DEBEN evaluarse con la hora oficial del
  Perú (Lima).
- **FR-028** (RF14, RF15, RF24; RNF05): Los entornos local y de demostración DEBEN cargar datos
  ficticios: penalidades en los tres estados, un estudiante con una sola falta, inasistencias por
  confirmar, notificaciones leídas y
  no leídas, medicamentos con stock mínimo, por vencer y vencidos, movimientos de kardex y recetas sin
  dispensar.

### Entidades clave (Key Entities)

- **Penalidad** (existe desde la feature 002): se añaden citas de origen, fecha de cumplimiento y datos
  de revocación (motivo, autor, fecha).
- **Inasistencia**: falta de una cita sujeta a control: ciclo, origen (médico o Sistema), situación,
  penalidad que originó y datos de confirmación, justificación o perdón.
- **Notificacion**: destinatario, tipo, asunto, mensaje, fecha, leída o no, y estado del envío por
  correo con su error.
- **Medicamento** (existe desde la feature 003): código, nombre, presentación, stock mínimo; su stock y
  vencimientos provienen de sus lotes.
- **Lote**: número, medicamento, existencias y fecha de vencimiento.
- **MovimientoInventario**: ingreso, dispensación o baja, con lote, cantidad, saldo, referencia, autor
  y fecha. Forma el kardex.
- **Dispensacion**: entrega de una receta: fecha, autor y cantidades por ítem.
- **Reporte**: se genera al pedirlo (tipo, filtros, fecha, autor, contenido); no se archiva.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: El 100 % de las segundas inasistencias computables produce exactamente una penalidad, en
  menos de 5 minutos desde que es computable. Ninguna inasistencia por confirmar o justificada sanciona.
- **SC-002**: El 100 % de las penalidades vencidas figura como Cumplida y deja reservar desde el primer
  intento posterior a su fin.
- **SC-003**: El 99 % de las citas reservadas con más de 24 horas recibe un solo recordatorio dentro de
  la ventana de FR-010; ninguna recibe dos.
- **SC-004**: Las notificaciones de reservar, cancelar y reprogramar aparecen en la campana en menos de
  1 minuto.
- **SC-005**: Un administrador revoca una penalidad en menos de 1 minuto y dispensa una receta de 2
  ítems en menos de 2 minutos.
- **SC-006**: En el 100 % de las pruebas las existencias totales (vencidas incluidas) son iguales a la
  suma de los movimientos y nunca son negativas.
- **SC-007**: Los totales de cada reporte coinciden en pantalla, CSV e impresión.
- **SC-008**: Un reporte de un año con los datos de demostración se muestra en menos de 5 segundos; el
  panel, en menos de 2,5 segundos en una conexión móvil 4G.
- **SC-009**: El 100 % de los intentos fuera de la matriz de FR-026 se rechazan sin entregar datos: con
  acceso denegado si el rol no permite la operación, o como inexistente si el recurso es ajeno.
- **SC-010**: Las secciones nuevas se usan de 375 px a 1440 px sin desplazamiento horizontal de la
  página y solo con el teclado, según WCAG 2.1 AA.

## Supuestos (Assumptions)

**Dependencias**

- La feature 001 aporta el Panel Administrativo, la campana, las preferencias de notificación y la
  bandeja de correo simulada; la 002, las citas y el bloqueo por penalidad; la 003, la marca de
  inasistencia, las recetas y el catálogo de medicamentos.
- El envío real de correo sigue deshabilitado por defecto.

**Decisiones por defecto** (revisables en `/speckit.clarify`)

- RN04: 30 días calendario, y RN05: límite solo informativo, ambas ya confirmadas en la feature 002.
- Las inasistencias de citas anteriores a la instalación de esta feature no generan penalidades
  (FR-001). Los datos de demostración se tratan como posteriores.
- No hay rol de farmacia: el administrador DBU gestiona y dispensa (requisitos §3).
- Las recetas no caducan para su entrega.
- Los médicos no reciben notificaciones de citas.
- "CSV/PDF" de CU-16: CSV y versión imprimible, que puede guardarse como PDF.
- No se reintenta automáticamente un correo fallido.

**Diferencias deliberadas con el prototipo** (sin respaldo en un RF o fuera de alcance)

- No se incluyen: "Sincronizar SGA", periodo académico, variación porcentual de la población,
  "descansos" de médicos, "Generar Orden Compra", "Iniciar Devolución", consumo promedio, ubicación en
  anaquel, "Capacidad de abastecimiento", archivos XLS, "Ver Expediente MPV", "Auditar Solicitudes
  MPV", "Enviar Recordatorio" manual, el filtro por tipo de penalidad (CU-10 lo nombra, pero solo
  existe una causa), rol "Farmacéutica Jefe" ni el conmutador de rol. La Mesa de
  Partes Virtual sigue siendo solo un enlace externo.
- La receta impresa deja de mostrar el diagnóstico, que sí figuraba en la feature 003.
- "Levantar sanción" se muestra como "Revocar penalidad".
- Los nombres y datos personales del prototipo no se reutilizan (Ley 29733).
