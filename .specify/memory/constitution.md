# Constitución del Sistema Web de Gestión de Citas de Bienestar Universitario UNSCH

Proyecto del curso Construcción y Evolución de Software (IS-388), Universidad Nacional de
San Cristóbal de Huamanga. Evoluciona el diseño elaborado en Diseño de Software (IS-387).
Todos los principios de esta constitución son **no negociables**.

## Principios Fundamentales (Core Principles)

### I. Desarrollo Guiado por Especificaciones (Spec-Driven)

- NO DEBE escribirse código de producción sin `spec.md`, `plan.md` y `tasks.md` de la
  feature correspondiente, revisados y aprobados por los analistas.
- Cada tarea de `tasks.md` DEBE referenciar al menos un requisito o caso de uso con la
  numeración oficial, p. ej. `RF07 / CU-05`; las reglas de negocio se citan como `RNxx`.
- Cada requisito funcional de una spec DEBE trazarse a un RF/CU de
  `docs/contexto/requisitos.md`. Un requisito sin respaldo se elimina o se marca
  `[NECESITA ACLARACIÓN]`; no se inventan requisitos.
- Un cambio de requisito durante la implementación DEBE reflejarse primero en
  `spec.md` (Clarifications), luego en `plan.md` y `tasks.md`, y recién después en el código.

**Razón:** garantiza la trazabilidad RF → CU → feature → código → prueba con el diseño de
IS-387, que es la evidencia central del trabajo integrador.

### II. Idioma y Nomenclatura

- Interfaz, mensajes al usuario (incluidos los errores de la API), specs, planes, tareas y
  documentación DEBEN estar en español (Perú).
- Código, identificadores, nombres de archivos, ramas y mensajes de commit DEBEN estar en
  inglés técnico.
- Los nombres de entidades de dominio PUEDEN conservar el término del modelo de IS-387
  (`Cita`, `HorarioAtencion`, `Penalidad`, `HistorialClinico`…), sin tildes ni ñ en
  identificadores, y de forma consistente en toda la base de código.

**Razón:** los usuarios y el curso son hispanohablantes; el inglés técnico mantiene el código
alineado con el ecosistema y sus herramientas.

### III. Plataforma Única Cloudflare

- La solución DEBE ser una sola aplicación desplegada como un Cloudflare Worker con
  Static Assets: el frontend SPA y la API se sirven desde el mismo Worker.
- La persistencia DEBE usar Cloudflare D1; las tareas programadas DEBEN usar Cron Triggers.
- Todo DEBE funcionar dentro de los límites del plan gratuito de Workers.
- Cualquier servicio de pago u opcional (p. ej. envío de correo) DEBE quedar detrás de una
  interfaz (puerto) con un adaptador simulado que se usa por defecto; el adaptador real solo
  se activa por configuración.
- NO DEBE usarse infraestructura fuera de Cloudflare (otros hostings, bases de datos,
  colas o servidores externos).

**Razón:** un único despliegue en el borde, gratuito y reproducible por cualquier integrante
del equipo y por el docente.

### IV. Seguridad y Privacidad de Datos Personales (Ley 29733)

- Las contraseñas DEBEN almacenarse con hash PBKDF2 mediante Web Crypto, con sal aleatoria
  única por usuario; nunca en texto plano ni con hashes rápidos (MD5, SHA-1, SHA-256 simple).
- La sesión DEBE viajar en una cookie `HttpOnly`, `Secure` y `SameSite=Lax`; los tokens de
  sesión NO DEBEN exponerse a JavaScript ni guardarse en `localStorage`.
- La autorización por rol DEBE verificarse en el servidor en cada endpoint; ocultar botones
  en la interfaz no es un control de acceso. El rol proviene de la sesión, nunca del cliente.
- Un estudiante DEBE poder ver únicamente sus propios datos clínicos y citas. El acceso a
  datos clínicos de terceros se limita al personal autorizado según la matriz de acceso
  definida en la spec, y se valida por recurso, no solo por rol.
- Los secretos DEBEN gestionarse solo con `wrangler secret` (o secretos del repositorio en
  CI); NO DEBEN aparecer en el código, en `wrangler.jsonc` ni en el historial de Git.
  `.dev.vars` y archivos equivalentes DEBEN estar en `.gitignore`.
- Los datos de demostración y semilla DEBEN ser ficticios: sin nombres, DNI, correos,
  fotos ni datos clínicos de personas reales (los avatares usan iniciales).

**Razón:** el sistema trata datos personales y de salud, protegidos por la Ley 29733; una
fuga o un acceso indebido es el riesgo más grave del proyecto.

### V. Integridad de Datos y Reglas de Negocio en el Servidor

- Toda regla de negocio (RN01–RN12 y las que fijen las specs) DEBE aplicarse en el servidor;
  la validación en la interfaz solo mejora la experiencia y nunca la sustituye.
- La base de datos DEBE reforzar la integridad con claves foráneas, restricciones `NOT NULL`
  y `CHECK`, e índices únicos; en particular, DEBE impedir por restricción la doble reserva
  de un mismo bloque (RN08), sin depender solo de una verificación previa.
- Las operaciones que modifican varias tablas DEBEN ejecutarse de forma atómica (batch
  de D1), para no dejar estados parciales.
- Las fechas y horas DEBEN guardarse en UTC y mostrarse en `America/Lima`; los cálculos
  de negocio que dependen del calendario (anticipación de 24 h, tolerancia de 10 min,
  vigencia de penalidades) DEBEN evaluarse en `America/Lima`.
- Las reglas recurrentes de calendario no son instantes: los días de la semana y la hora del día
  de las plantillas de horario y de la atención de cada especialidad DEBEN guardarse en hora
  civil de `America/Lima`, y convertirse a UTC al generar instantes con una única utilidad
  probada. Todo instante (bloques, citas, vigencias, cierres, auditoría) sigue en UTC.
- Los conflictos de concurrencia DEBEN responderse con un error explícito en español
  (p. ej. HTTP 409), nunca resolverse en silencio.

**Razón:** la duplicidad y los cruces de citas son parte del problema que el sistema resuelve;
la base de datos es la última línea de defensa.

### VI. Fidelidad Visual y Accesibilidad

- La interfaz DEBE seguir los prototipos de Google Stitch de `docs/contexto/ui/` y la guía
  `docs/contexto/diseno-ui.md` (paleta, tipografía, layout y componentes).
- Los colores DEBEN usarse solo mediante tokens (tema de estilos / variables CSS); NO
  DEBEN escribirse valores hexadecimales sueltos en los componentes.
- Cada pantalla DEBE ser usable entre 375 px y 1440 px de ancho, sin desbordamiento
  horizontal de la página.
- La interfaz DEBE cumplir WCAG 2.1 AA: contraste suficiente, foco visible, operación
  completa con teclado y `label` asociado a cada input (el placeholder no sustituye al label).
- Cada feature con interfaz DEBE incluir una tarea de verificación visual contra los
  prototipos que le correspondan.

**Razón:** RNF01 y RNF06 exigen una interfaz sencilla, fiel al diseño aprobado y accesible
desde cualquier navegador.

### VII. Calidad Verificable

- El código DEBE escribirse en TypeScript con modo `strict`; `any` explícito y
  `@ts-ignore` requieren justificación en la revisión del PR.
- Las entradas DEBEN validarse con esquemas compartidos entre el frontend y la API (una
  sola definición por contrato); la API valida siempre, aunque el frontend ya lo haya hecho.
- Cada regla de negocio y cada endpoint DEBEN tener pruebas automatizadas, incluidas las
  de autorización (un rol o usuario no autorizado recibe acceso denegado).
- Lint, typecheck y pruebas DEBEN pasar sin errores antes de cada merge; NO DEBEN
  desactivarse pruebas ni reglas de lint para hacer pasar el pipeline.

**Razón:** las pruebas son la evidencia objetiva de que las reglas y los permisos funcionan,
y permiten evolucionar el sistema sin regresiones.

### VIII. Simplicidad

- DEBERÍAN preferirse pocas dependencias, maduras y bien conocidas; toda dependencia
  nueva DEBE justificarse en `plan.md` (qué resuelve y por qué no basta la plataforma).
- NO DEBEN introducirse microservicios, múltiples Workers para la misma aplicación ni
  infraestructura fuera de Cloudflare.
- Se aplica YAGNI: no se construye nada que no exija un RF/CU vigente ni se anticipan
  funcionalidades fuera de alcance.

**Razón:** un equipo pequeño con un plazo académico necesita una base de código que todos
entiendan y puedan mantener.

### IX. Flujo Git y Entrega Continua

- Cada feature DEBE desarrollarse en su propia rama creada por Spec Kit (`00X-nombre`).
- Todo cambio a `main` DEBE entrar por Pull Request con descripción, enlaces a la spec y
  checklist de cumplimiento; no se hace push directo a `main`.
- Los commits DEBEN seguir Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`,
  `chore:`, `refactor:`…).
- `main` DEBE estar siempre desplegable: el pipeline de CI corre en cada PR.
- El despliegue a producción DEBE ocurrir automáticamente al hacer merge en `main`,
  incluidas las migraciones de D1; no hay despliegues manuales a producción salvo el
  primer aprovisionamiento.
- Hasta la Fase 3 (primer despliegue), el despliegue automático no es exigible. El CI mínimo
  (`npm run check` en cada PR) rige desde la feature 003.

**Razón:** el historial de ramas y PR es evidencia del proceso SDD, y el despliegue
automático mantiene la versión publicada igual a la aprobada.

## Fuentes de Verdad y Alcance

- **Requisitos:** `docs/contexto/requisitos.md` es la fuente de verdad de RF, RNF, CU, reglas
  de negocio (RN), modelo de dominio y datos semilla. Se usa **siempre** la numeración de RF
  de su tabla 1.1, aunque otros documentos de IS-387 usen otra.
- **Diseño visual:** `docs/contexto/diseno-ui.md` y las pantallas de `docs/contexto/ui/`.
- **Reglas pendientes:** las RN marcadas como pendientes de confirmar (p. ej. RN04, RN05,
  RN07) DEBEN resolverse en `/speckit.clarify` y registrarse en la spec antes de
  `/speckit.plan`.
- **Fuera de alcance**, salvo pedido expreso del docente mediante enmienda de la spec:
  integración real con el SGA, Mesa de Partes Virtual (solo enlace externo), pagos,
  telemedicina, app móvil nativa y firma digital certificada.
- **Artefactos solo de demostración:** el conmutador "Rol activo" del prototipo no se
  implementa (el rol viene de la sesión); los "Accesos de prueba" del login solo se muestran
  en el entorno de demostración y nunca en producción.

## Flujo de Trabajo y Puertas de Calidad

Cada feature recorre, en este orden: `/speckit.specify` → `/speckit.clarify` →
`/speckit.checklist` → `/speckit.plan` → `/speckit.tasks` → `/speckit.analyze` →
`/speckit.implement` → Pull Request → merge en `main`. Puertas obligatorias:

1. **Spec aprobada:** historias priorizadas con criterios Dado/Cuando/Entonces, requisitos
   trazados a RF/CU/RN y sin `[NECESITA ACLARACIÓN]` que bloqueen el diseño.
2. **Plan aprobado:** la sección "Constitution Check" de `plan.md` pasa los principios I–IX;
   las dependencias nuevas están justificadas.
3. **Tareas aprobadas:** cada tarea cita su RF/CU (y RN cuando aplica); las pruebas de cada
   endpoint y regla preceden a su implementación.
4. **Análisis limpio:** `/speckit.analyze` sin hallazgos CRÍTICOS ni ALTOS abiertos.
5. **Implementación verificada:** lint, typecheck y pruebas en verde al cerrar cada fase de
   `tasks.md`, y verificación visual contra los prototipos.
6. **PR revisado:** descripción, enlace a la spec, checklist de cumplimiento de la
   constitución y CI en verde; aprobado por al menos otro integrante del equipo.

## Gobernanza (Governance)

- **Supremacía:** esta constitución prevalece sobre specs, planes, tareas y cualquier otra
  práctica del proyecto. Ante un conflicto, se corrige el artefacto subordinado o se enmienda
  la constitución; no se admiten excepciones puntuales.
- **Enmiendas:** se proponen mediante un Pull Request que modifique solo
  `.specify/memory/constitution.md` (ejecutando `/speckit.constitution`), con el motivo del
  cambio, la nueva versión y la fecha. Requieren la aprobación del equipo de analistas. Al
  aprobarse se añade una fila al historial de enmiendas y se revisan las specs y planes en
  curso afectados.
- **Versionado semántico** (`MAJOR.MINOR.PATCH`):
  - MAJOR: se elimina o redefine un principio de forma incompatible.
  - MINOR: se añade un principio o sección, o se amplía materialmente una regla.
  - PATCH: aclaraciones, redacción o correcciones sin efecto semántico.
- **Fechas:** formato ISO `AAAA-MM-DD`. "Ratificada" es la fecha de adopción original;
  "Última enmienda" es la fecha de la última modificación aprobada.
- **Cumplimiento:** `/speckit.analyze` DEBE marcar como **CRÍTICA** cualquier violación de
  esta constitución en `spec.md`, `plan.md` o `tasks.md`; un hallazgo CRÍTICO bloquea
  `/speckit.implement` y el merge hasta corregirse. La revisión de cada PR DEBE verificar el
  cumplimiento de los principios I–IX.

### Historial de enmiendas

| Versión | Fecha | Motivo |
|---|---|---|
| 1.0.0 | 2026-12-06 | Ratificación inicial: principios I–IX, fuentes de verdad, puertas de calidad y gobernanza. |
| 1.0.1 | 2026-12-07 | Aclaración del principio V: las reglas recurrentes de calendario se guardan en hora civil de Lima (hallazgo C1 del análisis de la feature 002). |
| 1.1.0 | 2026-12-08 | Principio IX: el despliegue automático se exige desde la Fase 3 y el CI mínimo desde la feature 003 (hallazgo C1 del análisis de la feature 003). |

**Versión**: 1.1.0 | **Ratificada**: 2026-12-06 | **Última enmienda**: 2026-12-08
