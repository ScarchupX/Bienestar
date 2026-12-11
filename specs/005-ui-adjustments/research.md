# Investigación: ajustes de interfaz y asistente virtual (feature 005)

Fecha: 2026-12-10. No quedan puntos "NEEDS CLARIFICATION".

## R1. Modelo de IA

- **Decisión**: `@cf/google/gemma-4-26b-a4b-it` en Workers AI, con
  `chat_template_kwargs.enable_thinking: false`, `max_completion_tokens: 400` y `temperature: 0.2`.
  El texto de la respuesta está en `choices[0].message.content`. El nombre del modelo es una constante.
- **Motivo**: figura vigente en el catálogo de la cuenta (`wrangler ai models list`, 2026-12-10), es
  multilingüe y es de los más baratos: 0,10 USD por millón de tokens de entrada y 0,30 de salida. A
  0,011 USD por 1 000 neuronas, una pregunta (≈1 500 tokens de entrada y 300 de salida) gasta ≈22
  neuronas: **unas 450 preguntas al día** con las 10 000 gratuitas. Es un cálculo, no una medición.
- **Alternativas**: `@cf/zai-org/glm-4.7-flash` (precio parecido; reserva si Gemma no pasa SC-005);
  `llama-3.1-8b-instruct-fp8-fast` (descartado: ya no figura en el catálogo de la cuenta);
  `llama-4-scout` y `mistral-small-3.1` (gastan casi el triple).
- **Verificado el 10/12/2026**: responde con la cuenta gratuita y pasa las 25 preguntas (ver
  [assistant-test-questions.md](./assistant-test-questions.md)). El gasto en neuronas no se midió.

## R2. IA real, IA simulada y pruebas

- **Decisión**: puerto `Assistant` con dos adaptadores, como el correo. El real se usa solo si
  `ASSISTANT_ENABLED === "true"`; `wrangler.jsonc` lo activa en los entornos publicados. El servidor
  de desarrollo de Vite fija la variable en `false` (opción `config` del plugin), salvo que se arranque
  con `ASSISTANT_REMOTE=true`. En Vitest se fija en `false`. Sin `ASSISTANT_REMOTE`, Vite y Vitest usan
  `remoteBindings: false`, para que el binding `ai` no pida credenciales (el CI no las tiene).
- **Motivo**: constitución III (adaptador simulado por defecto). Workers AI no tiene simulación local:
  toda llamada va a la nube y gasta cupo. Así nadie del equipo tiene que cambiar su `.dev.vars`.
- **Verificar SC-005 antes de desplegar**: se activa a propósito arrancando con
  `ASSISTANT_REMOTE=true` (usa la sesión de `wrangler login`). FR-024 pide modo simulado en
  desarrollo; esta activación puntual es la única excepción.
- **Alternativa**: medir SC-005 solo después del despliegue. Descartada: un modelo que responde mal se
  descubriría ya publicado.

## R3. Límite de 20 preguntas

- **Decisión**: tabla `uso_asistente` (estudiante, día de Lima, cantidad). Antes de llamar a la IA se
  suma 1 con un `INSERT … ON CONFLICT DO UPDATE … WHERE questions < 20 RETURNING`; si no devuelve
  fila, se rechaza. Si la IA falla, se resta 1.
- **Motivo**: una sola sentencia impide pasar el límite con peticiones simultáneas, y solo cuentan las
  preguntas respondidas (FR-022).
- **Alternativa**: contar en memoria (se pierde entre instancias del Worker).

## R4. Datos personales y conversación

- **Decisión**: una función compartida detecta correos, 8 o más dígitos seguidos y teléfonos escritos
  en grupos de tres. La interfaz la usa para avisar y el servidor para rechazar (constitución V),
  revisando todos los mensajes del estudiante que lleguen. El historial vive en el navegador; se envían
  como máximo los 6 últimos mensajes. Nada se guarda ni se registra: ante un error solo se anota su
  tipo.
- **Límite conocido**: no detecta nombres ni síntomas (riesgo aceptado, FR-019b).

## R5. Información oficial

- **Decisión**: el servidor arma las instrucciones en cada pregunta con el reglamento compartido
  (`REGULATION`, `CANCELLATION_LIMIT`, `URGENCY_NOTICE`), un texto fijo (cómo usar el sistema,
  atención presencial) y las especialidades con sus horarios leídas de la base (1 consulta).
- **Motivo**: una sola fuente; si cambia el reglamento o un horario, el asistente lo sabe.
- **Alternativa**: búsqueda semántica sobre documentos. Descartada: todo cabe en el mensaje.

## R6. Calendario del médico

- **Decisión**: `GET /doctor/agenda/week` pasa a devolver, por cada día de lunes a sábado, los mismos
  horarios que la vista diaria (2 consultas para toda la semana). La interfaz dibuja una tabla HTML
  (columnas = días, filas = horas). Con menos de 768 px, CSS muestra solo la columna del día elegido.
- **Motivo**: una tabla es accesible con teclado y lector de pantalla sin librerías.
- **Alternativas**: pedir 6 veces la vista diaria (6 peticiones por minuto); una librería de
  calendario (dependencia nueva sin necesidad).
- La ruta diaria `GET /doctor/agenda` se conserva sin cambios.

## R7. Reserva por pasos

- **Decisión**: `BookingPage` guarda el paso actual en estado local y muestra un bloque por paso,
  reutilizando `Stepper`, `DoctorCard`, `WeekCalendar`, `SlotGrid` y `SummaryPanel`. Al cambiar de
  paso, el foco va al título del paso.
- **Motivo**: recargar vuelve al paso 1 (FR-003a) sin hacer nada más.
- **Alternativa**: una ruta por paso (obliga a guardar un borrador, que la spec descarta).

## R8. Administración por páginas

- **Decisión**: una ruta por sección bajo `/admin/…`, reutilizando los componentes actuales (su título
  pasa a `h1`). `/admin#farmacia` y demás direcciones antiguas redirigen. La página de inicio del
  administrador pasa a ser `/admin` y `/inicio` le redirige.
- **Motivo**: cambia la navegación sin tocar la API ni las reglas.
