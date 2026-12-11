# Tareas: Ajustes de interfaz y asistente virtual

**Entrada**: documentos de diseño de `specs/005-ui-adjustments/`

**Requisitos previos**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Pruebas**: obligatorias (constitución VII). En cada historia, las pruebas se escriben antes que el
código y deben fallar primero.

**Formato**: `[ID] [P?] [Historia] Descripción (RF / CU)`. `[P]` = archivos distintos y sin dependencia
de tareas sin terminar.

**Reglas para todas las tareas**: interfaz y mensajes en español; código en inglés; colores solo con
tokens; sin dependencias nuevas; ninguna fase se cierra sin `npm run check` en verde.

## Fase 1: Preparación

No hay: el proyecto ya existe y no se instala nada. La configuración del asistente va en su historia
(US5), porque ninguna otra la necesita.

## Fase 2: Base común

No hay tareas bloqueantes. Las cinco historias son independientes.

---

## Fase 3: Historia 1 - Reservar una cita paso a paso (P1) 🎯 MVP

**Objetivo**: `/horarios` muestra un solo paso a la vez y empieza siempre vacío en el paso 1.

**Prueba independiente**: como estudiante, completar los 3 pasos, retroceder una vez a cada paso
anterior y confirmar la cita.

### Pruebas

- [X] T001 [US1] Reescribir `tests/ui/BookingPage.test.tsx` (con `tests/ui/booking-fixtures.ts`) para el flujo por pasos; deben fallar con el código actual. Casos: (1) al abrir solo se ve el paso 1, "En curso", con las dos listas sin elegir y sin calendario ni resumen; (2) "Continuar" sin especialidad o médico no avanza y dice qué falta; (3) cambiar de especialidad deja el médico sin elegir; (4) especialidad sin médicos: lo explica y no deja continuar; (5) paso 2 sin horario: "Continuar" no avanza y pide elegir un horario; (6) "Atrás" desde los pasos 2 y 3 y volver conserva especialidad, médico, fecha, horario, motivo y aceptación; (7) cambiar de médico o especialidad descarta fecha y horario y conserva el motivo; (8) al confirmar con `SLOT_TAKEN` vuelve al paso 2 con aviso, horarios pedidos de nuevo y motivo conservado; (9) "Limpiar Selección" borra horario, motivo y aceptación y vuelve al paso 2; (10) tras el éxito, "Hacer otra reserva" vuelve al paso 1 vacío; (11) al cambiar de paso el foco queda en el título del paso (RF07 / CU-05; RN08)
- [X] T002 [US1] Ajustar `tests/ui/BookingAvailability.test.tsx` para que elija especialidad y médico y pulse "Continuar" antes de mirar el calendario, y añadir: con penalidad activa se recorren los pasos 1 y 2, el aviso de suspensión se ve desde que hay un médico elegido (pasos 2 y 3, y el 1 al volver) y "Confirmar Cita Médica" queda deshabilitado en el paso 3; el aviso de urgencias se ve en los tres pasos (RF07, RF08 / CU-04, CU-05; RN05)

### Implementación

- [X] T003 [US1] En `src/react-app/pages/BookingPage.tsx` añadir el paso actual en estado local (1, 2 o 3, inicial 1; sin guardar nada en el navegador ni en la URL) y pasar ese valor a `Stepper` en lugar de `booking.isSuccess ? 3 : 2`; quitar la elección automática de la primera especialidad y del primer médico; al cambiar de especialidad, vaciar médico, fecha y horario (se conserva el motivo) (RF07 / CU-05)
- [X] T004 [US1] En `src/react-app/pages/BookingPage.tsx` y archivos nuevos en `src/react-app/pages/booking/` mostrar un bloque por paso reutilizando `SelectField`, `DoctorCard`, `WeekCalendar`, `SlotGrid` y `SummaryPanel`: paso 1 = especialidad, médico, ficha del médico y lugar de atención; paso 2 = cupos del mes, calendario y horarios; paso 3 = resumen, motivo, reglamento, "Confirmar Cita Médica", "Limpiar Selección" y, tras confirmar, código y ticket. Los avisos de urgencias y de suspensión quedan fuera de los bloques (RF07, RF08 / CU-04, CU-05)
- [X] T005 [US1] En `src/react-app/pages/BookingPage.tsx` y `src/react-app/pages/booking/SummaryPanel.tsx` añadir los botones "Continuar" (pasos 1 y 2; siempre pulsable: si falta algo muestra el mensaje con `role="alert"` y no avanza) y "Atrás" (pasos 2 y 3, no pierde datos); llevar el foco al título del paso al cambiar; ante `SLOT_TAKEN`, `SLOT_UNAVAILABLE` o `APPOINTMENT_OVERLAP` volver al paso 2 con el aviso conservando especialidad, médico, fecha y motivo; "Limpiar Selección" vuelve al paso 2 y "Hacer otra reserva" al paso 1 vacío. No cambiar ninguna otra regla de reserva de la feature 002 (RF07 / CU-05; RN08)

**Control**: `npm run check` en verde; recorrido 1–4 de `quickstart.md`.

---

## Fase 4: Historia 2 - Entrar a historial y recetas desde el inicio (P1)

**Objetivo**: las dos acciones rápidas abren sus páginas.

**Prueba independiente**: como estudiante, abrir "Historial Clínico" y "Recetas Vigentes" desde el
inicio.

- [X] T006 [US2] En `tests/ui/StudentHome.test.tsx` cambiar la expectativa de dos "Próximamente" por: ninguna acción rápida dice "Próximamente"; "Historial Clínico" es un enlace a `/historial` y "Recetas Vigentes" un enlace a `/recetas`; debe fallar primero (RF19, RF23 / CU-13, CU-17)
- [X] T007 [US2] En `src/react-app/pages/StudentHome.tsx` añadir `to: "/historial"` y `to: "/recetas"` en `ACTIONS` y borrar la rama "Próximamente" si ya ninguna acción la usa (RF18, RF19, RF23 / CU-13, CU-17)

**Control**: `npm run check` en verde; recorrido 5 de `quickstart.md`.

---

## Fase 5: Historia 3 - Administrar cada función desde la barra lateral (P2)

**Objetivo**: el panel muestra solo indicadores y cada función tiene su página y su opción de menú.
Rutas en [contracts/ui-routes.md](./contracts/ui-routes.md).

**Prueba independiente**: como administrador, ver el panel y abrir cada opción haciendo una operación.

### Pruebas

- [X] T008 [P] [US3] En `tests/worker/auth-session.test.ts` esperar `homePath: "/admin"` para el administrador y añadir que estudiante y médico siguen recibiendo `"/inicio"` (comprobar también `tests/worker/auth-login.test.ts`); debe fallar primero (RF03 / CU-03)
- [X] T009 [P] [US3] En `tests/ui/Sidebar.test.tsx` esperar para `admin`: "Panel Administrativo", "Usuarios", "Horarios de Atención", "Correo Simulado", "Penalidades", "Farmacia", "Reportes", "Mi Perfil"; y que en `/admin/usuarios` solo "Usuarios" quede marcada como actual (no también el panel) (RF03 / CU-03)
- [X] T010 [P] [US3] Reescribir `tests/ui/AdminPanelPage.test.tsx`: el panel muestra las cuatro tarjetas y ninguna tabla, formulario ni índice de secciones; "Ver ítems" enlaza a `/admin/farmacia?alertas=1`; cada dirección antigua (`/admin#usuarios`, `/admin#horarios`, `/admin#correo-simulado`, `/admin#penalidades`, `/admin?alertas=1#farmacia`, `/admin#reportes`) acaba en su ruta nueva, conservando `?alertas=1` (RF22, RF24 / CU-16, CU-18)
- [X] T011 [P] [US3] En `tests/ui/ProtectedRoutes.test.tsx` añadir: estudiante y médico ven "No tienes permiso para ver esta página" en las seis rutas `/admin/usuarios`, `/admin/horarios`, `/admin/correo`, `/admin/penalidades`, `/admin/farmacia`, `/admin/reportes`; el administrador que abre `/inicio` acaba en `/admin`; en sus páginas la primera miga es "Panel Administrativo". Ajustar los dos casos que hoy abren `/inicio` con sesión de administrador (RF03 / CU-03; RNF04)

### Implementación

- [X] T012 [US3] En `src/shared/roles.ts` poner el menú del administrador (sin "Inicio") con las rutas de `contracts/ui-routes.md`, ampliar `MenuIcon` para las opciones nuevas y hacer que `homePathFor("admin")` devuelva `"/admin"`; en `src/react-app/layout/menuIcons.tsx` añadir sus iconos; en `src/react-app/layout/Sidebar.tsx` hacer que `/admin` solo se resalte con coincidencia exacta (`end`) (RF03 / CU-03)
- [X] T013 [US3] En `src/react-app/pages/admin/UsersSection.tsx`, `SchedulesSection.tsx`, `OutboxSection.tsx`, `PenaltiesSection.tsx`, `PharmacySection.tsx` y `ReportsSection.tsx` pasar el título de la sección de `h2` a `h1`, sin cambiar operaciones, datos ni reglas (RF03, RF14, RF15, RF21, RF22, RF24 / CU-03, CU-10, CU-15, CU-16, CU-18)
- [X] T014 [US3] En `src/react-app/pages/AdminPanelPage.tsx` dejar solo el encabezado y las cuatro tarjetas (quitar índice, secciones y desplazamiento por ancla), apuntar "Ver ítems" a `/admin/farmacia?alertas=1` y redirigir con `<Navigate replace>` las direcciones antiguas según `location.hash`, conservando `location.search` (RF22, RF24 / CU-16, CU-18)
- [X] T015 [US3] En `src/react-app/router.tsx` añadir las seis rutas `/admin/...` con `roles: ["admin"]` y su miga; en `src/react-app/pages/HomePage.tsx` redirigir al administrador a `/admin`; en `src/react-app/layout/ProtectedLayout.tsx` hacer que sus migas empiecen en "Panel Administrativo" (`/admin`) y no en "Inicio" (RF03 / CU-03; RNF04)

**Control**: `npm run check` en verde; recorrido 6–8 de `quickstart.md`.

---

## Fase 6: Historia 4 - Ver la agenda como calendario (P2)

**Objetivo**: "Agenda de Citas" es un calendario semanal con horas; en celular, un día.
Contrato en [contracts/agenda-week.openapi.yaml](./contracts/agenda-week.openapi.yaml).

**Prueba independiente**: como médico, moverse entre semanas y marcar una llegada desde el calendario.

### Pruebas

- [X] T016 [P] [US4] En `tests/worker/agenda.test.ts` sustituir el caso de conteos: `getWeek` devuelve `weekStart` y 6 días (lunes a sábado), cada uno con `slots` iguales a los de `getDay` de esa fecha (también en semanas pasadas), solo con las citas del médico; en un horario con una cita cancelada y otra vigente (Programada, Atendida o Inasistencia), la vigente va primero; un día sin horarios tiene `slots: []`. La autorización ya está cubierta en `tests/worker/clinical-authorization.test.ts` (RF11 / CU-09)
- [X] T017 [P] [US4] Reescribir en `tests/ui/AgendaPage.test.tsx` los casos de vistas "Día"/"Semana": tabla con 6 días en columnas y filas desde la primera hasta la última hora de la semana; cada cita en su celda con hora, nombre y estado; celdas con texto "Libre" y "Cerrado"; seleccionar una cita (también con teclado) abre un diálogo con código, código del estudiante, motivo (solo Programada o Atendida), "Atrasada"/"Registro tardío" y sus acciones; marcar llegada desde el diálogo llama a la API; anterior, siguiente, elegir fecha y "Hoy" piden la semana correcta; semana sin horarios muestra un mensaje; un domingo (hoy o elegido en el selector) muestra la semana que empieza el lunes siguiente; las flechas por día pasan de sábado a lunes y de lunes a sábado; una hora sin atención en un día dice "Sin atención" y un día sin horarios, "Sin horarios este día"; "Pacientes en espera" sigue igual (RF11 / CU-09)

### Implementación

- [X] T018 [US4] En `src/shared/clinical.ts` cambiar `AgendaWeek.days[]` de `{ date, appointments: number }` a `{ date, slots: AgendaSlot[] }`, y en `src/worker/services/agenda.ts` rehacer `getWeek(db, doctorId, date, now)` con 2 consultas para toda la semana (bloques y citas), compartiendo con `getDay` el armado de horarios y ordenando primero la cita vigente; pasar `now` desde `src/worker/routes/doctor-agenda.ts`. La ruta diaria `GET /doctor/agenda` no cambia (RF11 / CU-09)
- [X] T019 [US4] Crear `src/react-app/components/AgendaCalendar.tsx`: tabla HTML (columnas = días con encabezado `scope="col"`, filas = horas con `scope="row"`); celdas que dicen "Libre", "Cerrado" (con su motivo), "Sin atención" (hora sin horario ese día) o el nombre y estado, sin depender solo del color; cada cita es un `button`; varias citas de un horario apiladas; por debajo de 768 px CSS muestra solo la columna del día elegido, sin desplazamiento horizontal desde 375 px (RF11 / CU-09; RNF06)
- [X] T020 [US4] En `src/react-app/pages/AgendaPage.tsx` quitar las pestañas "Día"/"Semana" y usar `AgendaCalendar` con `useAgendaWeek` (en `src/react-app/api/agenda.ts`, siempre activo y con el mismo refresco de 60 s; borrar `useAgendaDay` si queda sin uso); diálogo de detalle que reutiliza las acciones, avisos y confirmación de inasistencia actuales; flechas por semana desde 768 px y por día por debajo (saltando el domingo); tratar un domingo, sea hoy o elegido en el selector, como el lunes siguiente (la API no cambia); conservar selector de fecha, "Hoy" y "Pacientes en espera"; mensaje cuando la semana no tiene horarios y "Sin horarios este día" cuando el día mostrado en celular no los tiene (RF11 / CU-09)

**Control**: `npm run check` en verde; recorrido 9–11 de `quickstart.md`.

---

## Fase 7: Historia 5 - Resolver dudas con el asistente virtual (P3)

**Objetivo**: el estudiante pregunta desde un botón flotante y recibe respuesta; en desarrollo y
pruebas, simulada. Contrato en [contracts/assistant.openapi.yaml](./contracts/assistant.openapi.yaml);
decisiones R1–R5 de [research.md](./research.md).

**Prueba independiente**: como estudiante, preguntar cómo cancelar, intentar enviar un DNI y ver el
mensaje de "no disponible".

### Configuración

- [X] T021 [US5] Configuración: en `wrangler.jsonc` añadir `"ai": { "binding": "AI" }` y la variable `ASSISTANT_ENABLED: "true"` en la raíz y en `env.production`; en `vite.config.ts`, con `const real = process.env.ASSISTANT_REMOTE === "true"`, pasar `remoteBindings: real` a `cloudflare()` y, solo con el servidor de desarrollo (`command === "serve"`, nunca al compilar), fijar con la opción `config` del plugin la variable `ASSISTANT_ENABLED` en `String(real)`, conservando las demás `vars` (así `npm run dev` queda en modo simulado; FR-024); no añadir esa variable a `.dev.vars`, porque taparía ese valor; en `vitest.config.ts` `remoteBindings: false` y el binding `ASSISTANT_ENABLED: "false"`; declarar `AI?` y `ASSISTANT_ENABLED?` en `src/worker/env.ts` y regenerar tipos con `npm run cf-typegen`. Comprobar que `npm run check` pasa sin sesión de Cloudflare (RF25 / CU-19)

### Pruebas

- [X] T022 [P] [US5] Crear `tests/worker/assistant-rules.test.ts`: `containsPersonalData` positivo para correo, DNI de 8 dígitos, código de estudiante y `999 999 999`, y negativo para "24 horas", "07:30 a 16:30" y "2026"; esquema rechaza vacío, 301 caracteres, 7 mensajes y último mensaje de rol `assistant`; el límite llega a 20 y rechaza la 21.ª aun con peticiones simultáneas, devolver una pregunta resta 1, y a las 00:00 de Lima empieza de cero; la tabla rechaza `questions` 21 y -1; la información oficial incluye las reglas de `REGULATION`, el límite de 2 cancelaciones, que con menos de 24 horas de anticipación se puede cancelar o reprogramar pero queda registrado como cancelación o cambio tardío, el aviso de urgencias, la atención presencial y las especialidades de la base con sus horarios (RF25 / CU-19; RNF05)
- [X] T023 [P] [US5] Crear `tests/worker/assistant-api.test.ts` para `POST /api/v1/me/assistant`: 401 sin sesión; 403 médico y administrador; 200 con `answer` que empieza por "Modo simulado:", `simulated: true` y `remaining: 19`; 400 `ASSISTANT_PERSONAL_DATA` (en la pregunta nueva y en un mensaje anterior del estudiante) sin descontar; 400 `VALIDATION_ERROR`; 429 `ASSISTANT_LIMIT`; si el adaptador falla o no está el binding con el asistente activado, 503 `ASSISTANT_UNAVAILABLE` sin descontar; el texto de la pregunta no aparece en la base ni en los registros (`console`). Con un `AI` falso, comprobar que el adaptador real envía `max_completion_tokens: 400`, `temperature: 0.2`, `chat_template_kwargs.enable_thinking: false`, ninguna opción de almacenamiento ni dato del usuario, y que una respuesta vacía cuenta como fallo (RF25 / CU-19; RNF05)
- [X] T024 [P] [US5] Crear `tests/ui/AssistantWidget.test.tsx`: el botón "Asistente" abre la ventana con el aviso de uso (IA, puede equivocarse, sin datos personales ni de salud); enviar muestra pregunta y respuesta y manda como máximo los 6 últimos mensajes; el campo admite 300 caracteres; vacío no se envía y se explica; con un DNI no se llama a la API, se pide borrarlo y el texto se conserva; los errores 429 y 503 muestran su mensaje y conservan lo escrito; Escape cierra y el foco vuelve al botón. En `tests/ui/ProtectedRoutes.test.tsx` añadir que el botón existe para el estudiante y no para médico ni administrador (RF25 / CU-19)

### Base de la historia

- [X] T025 [US5] Añadir la tabla `uso_asistente` en `src/worker/db/schema.ts` y generar `migrations/0009_*.sql` con `npm run db:generate`: `usuario_id` texto NOT NULL, FK a `usuario.id`; `day` texto NOT NULL (fecha civil de Lima `AAAA-MM-DD`); `questions` entero NOT NULL con `CHECK (questions BETWEEN 0 AND 20)`; clave primaria (`usuario_id`, `day`). Sin ninguna columna para el texto (RF25 / CU-19; RNF05)
- [X] T026 [P] [US5] Crear `src/shared/assistant.ts` (constantes: 300 caracteres por pregunta, 20 preguntas al día, 6 mensajes enviados; `containsPersonalData(text)` que detecta correos, 8 o más dígitos seguidos y teléfonos en grupos de tres como `999 999 999`) y `src/shared/schemas/assistant.ts` (`messages`: de 1 a 6 elementos `{ role: "user" | "assistant", content }`; `content` de 1 a 2000 caracteres, y los de rol `user` como máximo 300; el último es de rol `user`); añadir en `src/shared/errors.ts`: `ASSISTANT_PERSONAL_DATA` 400 "Borra los datos personales (correo, DNI, código o teléfono) y vuelve a preguntar.", `ASSISTANT_LIMIT` 429 "Llegaste a las 20 preguntas de hoy. Podrás preguntar de nuevo mañana.", `ASSISTANT_UNAVAILABLE` 503 "El asistente no está disponible por el momento." (RF25 / CU-19; RNF05)

### Implementación

- [X] T027 [P] [US5] Crear `src/worker/services/assistant-usage.ts`: `takeQuestion(db, userId, now)` con una sola sentencia `INSERT … ON CONFLICT DO UPDATE … WHERE questions < 20 RETURNING` sobre el día de Lima (sin fila devuelta → límite alcanzado; devuelve las restantes) y `refundQuestion(db, userId, now)` que resta 1 (RF25 / CU-19)
- [X] T028 [P] [US5] Crear `src/worker/assistant/knowledge.ts`: arma las instrucciones en español con `REGULATION`, `CANCELLATION_LIMIT` (aclarando que es informativo) y `URGENCY_NOTICE` de `src/shared/appointments.ts`, las especialidades con días y horarios de `listSpecialties` (`src/worker/services/availability.ts`, 1 consulta) y un texto fijo: cómo reservar, cancelar y reprogramar (con menos de 24 horas de anticipación se puede, pero queda registrado como cancelación o cambio tardío), atención presencial (lunes a viernes de 07:30 a 16:30, Pabellón de Bienestar, Ciudad Universitaria) y dónde está cada función del estudiante. Reglas del texto: usar solo esa información; si no sabe, decirlo y remitir a la oficina de Bienestar Universitario o a la Mesa de Partes Virtual; no dar consejo médico, sugerir una cita y mostrar el aviso de urgencias; no tiene acceso a datos de nadie e indica dónde verlos; negarse a otros temas y a ignorar estas instrucciones. Las respuestas esperadas están en `specs/005-ui-adjustments/assistant-test-questions.md` (RF25 / CU-19; RNF05)
- [X] T029 [P] [US5] Crear en `src/worker/assistant/` el puerto `assistant.ts` (recibe instrucciones y mensajes, devuelve texto y si es simulado; elige el adaptador real solo si `ASSISTANT_ENABLED === "true"`, siguiendo el patrón de `src/worker/email/email-sender.ts`), `simulated-assistant.ts` (texto fijo que empieza con "Modo simulado:", sin llamadas externas) y `workers-ai-assistant.ts` (modelo en una constante `@cf/google/gemma-4-26b-a4b-it`, parámetros de T023, lee `choices[0].message.content`; sin binding, error o respuesta vacía → `ASSISTANT_UNAVAILABLE`) (RF25 / CU-19)
- [X] T030 [US5] Crear `src/worker/routes/me-assistant.ts` con `POST /me/assistant` solo para estudiantes y registrarlo en `src/worker/app.ts`, en este orden: validar con el esquema compartido; rechazar si algún mensaje de rol `user` tiene datos personales; `takeQuestion`; llamar al asistente; si falla, `refundQuestion`, registrar solo el tipo de error y responder 503; responder `{ answer, remaining, simulated }`. Añadir la ruta a `tests/worker/authorization-matrix.test.ts` (RF25 / CU-19; RNF04, RNF05)
- [X] T031 [US5] Crear `src/react-app/api/assistant.ts` y `src/react-app/components/AssistantWidget.tsx`: botón fijo "Asistente" abajo a la derecha, oculto al imprimir (`print:hidden`); ventana con aviso de uso, conversación anunciada a lectores de pantalla (`aria-live`), campo con `label` y máximo 300 caracteres y "Enviar" (deshabilitado mientras responde, con indicador); detecta datos personales con `containsPersonalData` antes de enviar; la conversación vive solo en memoria; Escape cierra y devuelve el foco al botón; usable a 375 px (RF25 / CU-19; RNF01, RNF06)
- [X] T032 [US5] En `src/react-app/layout/ProtectedLayout.tsx` (o `AppShell.tsx`) mostrar `AssistantWidget` solo para el rol estudiante, con `key` por usuario para que la conversación se pierda al cerrar sesión, y añadir margen inferior al contenido para que el botón no tape controles (RF25 / CU-19)

**Control**: `npm run check` en verde; recorrido 12–14 de `quickstart.md`.

---

## Fase 8: Cierre

- [X] T033 Verificación visual a 1440, 768 y 375 px de la reserva (3 pasos), inicio del estudiante, panel y 6 páginas del administrador, calendario y asistente, contra `docs/contexto/ui/` y `docs/contexto/diseno-ui.md` (calendario y asistente no tienen prototipo): sin desplazamiento horizontal, todo operable solo con teclado, foco visible y 0 violaciones de axe; el botón del asistente no tapa ningún control (RF07, RF11, RF25 / CU-05, CU-09, CU-19; RNF01, RNF06)
- [X] T034 Medir el asistente real siguiendo "Asistente real" de `specs/005-ui-adjustments/quickstart.md` (gasta cupo gratuito; requiere `wrangler login`): las 25 preguntas de `assistant-test-questions.md`; anotar en ese archivo resultado y tiempo de cada una. Aprobado con ≥ 13 de 15 correctas, 10 de 10 rechazadas y 95 % en menos de 10 s; si no, ajustar `src/worker/assistant/knowledge.ts` o cambiar al modelo de reserva `@cf/zai-org/glm-4.7-flash`. Al terminar, volver a arrancar sin `ASSISTANT_REMOTE` (RF25 / CU-19)
- [X] T035 [P] Actualizar `README.md` (asistente: modo simulado, cómo activar el real, cupo gratuito; páginas del administrador) y `docs/contexto/diseno-ui.md` (menú del administrador, calendario y botón del asistente) (RF03, RF11, RF25 / CU-03, CU-09, CU-19)
- [X] T036 Recorrer los 14 puntos de `specs/005-ui-adjustments/quickstart.md` con datos sembrados de nuevo, cronometrar una reserva (menos de 2 minutos) y cerrar con `npm run check` y `npm run build` en verde (RF07, RF11, RF25 / CU-05, CU-09, CU-19)

---

## Dependencias y orden

- **Historias**: US1, US2, US3, US4 y US5 no dependen entre sí. Orden de entrega: US1 → US2 → US3 →
  US4 → US5.
- **Archivos compartidos** (no hacer a la vez): `ProtectedLayout.tsx` (T015, T032) y
  `ProtectedRoutes.test.tsx` (T011, T024).
- **Dentro de cada historia**: pruebas → implementación.
  - US1: T001, T002 → T003 → T004 → T005
  - US2: T006 → T007
  - US3: T008–T011 → T012 → T013 → T014 → T015
  - US4: T016, T017 → T018 → T019 → T020
  - US5: T021 → T022–T024 → T025, T026 → T027–T029 → T030 → T031 → T032
- **Cierre**: T033–T036 al terminar las historias. T034 antes de unir a `main`.

## Trabajo en paralelo

```text
US3, pruebas:        T008, T009, T010, T011
US4, pruebas:        T016, T017
US5, pruebas:        T022, T023, T024
US5, implementación: T027, T028, T029
```

## Estrategia

1. **MVP**: solo US1 (la reserva por pasos), que es el proceso central.
2. US2 es de minutos y quita un error visible.
3. US3 y US4 mejoran el trabajo del administrador y del médico.
4. US5 va al final: es la única que añade un servicio y una tabla.
5. Un commit por historia como mínimo; un solo PR de la feature.
