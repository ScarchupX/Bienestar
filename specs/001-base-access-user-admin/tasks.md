---
description: "Lista de tareas de la feature 001: base del sistema, acceso y administración de usuarios"
---

# Tareas: Base del sistema, acceso y administración de usuarios

**Entrada**: documentos de diseño en `specs/001-base-access-user-admin/`

**Prerrequisitos**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/README.md), [quickstart.md](./quickstart.md)

**Pruebas**: TDD obligatorio (pedido de los analistas y constitución VII). En cada fase, las tareas de
pruebas van primero y deben **fallar** antes de implementar.

**Organización**: por historia de usuario, en orden de prioridad (US1 P1 → US2 P2 → US3 P2 → US4 P3).
Cada tarea empieza con el RF/CU (o RNF / principio de la constitución en el andamiaje) que la
justifica, para mantener la trazabilidad con IS-387 (constitución I).

## Formato: `[ID] [P?] [Historia] RF/CU — Descripción`

- **[P]**: se puede hacer en paralelo (archivos distintos, sin dependencias pendientes).
- **[US1]…[US4]**: historia de usuario de la [spec](./spec.md).
- Rutas relativas a la raíz del repositorio, según la estructura de [plan.md](./plan.md).
- Al cerrar cada fase: `npm run check` sin errores (lint + typecheck + pruebas).

---

## Fase 1: Andamiaje (Setup)

**Propósito**: crear el proyecto, su configuración y la base visual.

- [X] T001 RNF07 / Constitución III — Crear el proyecto con la plantilla oficial ejecutando `npm create cloudflare@latest -- --template=cloudflare/templates/vite-react-template` en una carpeta temporal y mover su contenido a la raíz del repositorio, conservando `docs/`, `specs/`, `.specify/` y `.claude/`; nombre del Worker y del paquete `bienestar-unsch` en `package.json` y `wrangler.jsonc`; comprobar que `npm run dev` levanta la SPA y `/api/` responde
- [X] T002 RNF07 / Constitución III — Configurar `wrangler.jsonc`: `compatibility_date` reciente; `"assets": { "not_found_handling": "single-page-application", "run_worker_first": ["/api/*"] }`; binding D1 `"binding": "DB"`, `"database_name": "bienestar-unsch-db"`, `"migrations_dir": "migrations"` (con `database_id` provisional hasta el primer despliegue); `vars` por defecto `APP_ENV="demo"` y `DEMO_MODE="true"`, y entorno `env.production` con `APP_ENV="production"` y `DEMO_MODE="false"` (research R15)
- [X] T003 RNF07 / Constitución VIII — Instalar dependencias en `package.json`: `hono`, `@hono/zod-validator`, `zod`, `drizzle-orm`, `react-router`, `@tanstack/react-query`, `lucide-react`, `@fontsource-variable/source-serif-4`, `@fontsource-variable/source-sans-3`; de desarrollo: `drizzle-kit`, `tailwindcss`, `@tailwindcss/vite`, `vitest` (versión compatible con `@cloudflare/vitest-pool-workers`), `@cloudflare/vitest-pool-workers`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `eslint`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y`, `prettier`, `tsx`
- [X] T004 [P] RF01–RF06 / CU-01, CU-02, CU-03 · Constitución VII — Activar `"strict": true` y `"noUncheckedIndexedAccess": true` en `tsconfig.app.json`, `tsconfig.worker.json` y `tsconfig.node.json`, y declarar el alias `@shared/*` → `src/shared/*` en los tres
- [X] T005 [P] RF01–RF06 / CU-01, CU-02, CU-03 · Constitución VII — Crear `eslint.config.js` (configuración plana con `typescript-eslint`, `react-hooks` y `jsx-a11y` en modo recomendado) y `.prettierrc`
- [X] T006 RNF06 / Constitución VI — Configurar `vite.config.ts`: plugins `react()`, `tailwindcss()` y `cloudflare()`; alias `@shared` → `src/shared`; `define: { __APP_VERSION__: JSON.stringify(version de package.json) }` (research R19)
- [X] T007 [P] RNF06 / Constitución VI — Crear `src/react-app/styles/tokens.css` con `@import "tailwindcss";` y `@theme { --color-*: initial; ... }` declarando solo los tokens de `docs/contexto/diseno-ui.md`: `guinda-700 #5D0104`, `guinda-800 #5A0000`, `guinda-900 #450000`, `rojo-500 #A21D22`, `rojo-600 #B00000`, `fondo #EBEEF3`, `superficie #FFFFFF`, `superficie-sutil #F1F4F9`, `chip-rosa #F7E8EB`, `chip-alerta #FFDEDC`, `exito-fondo #DDF5E6`, `exito-texto #1E8E4E`, `advertencia-fondo #FFF4D6`, `advertencia-texto #9A6B00`, `texto #1F1A1A`, `texto-secundario #5F5A5A`, `blanco #FFFFFF`; fuentes `--font-serif: "Source Serif 4 Variable"` y `--font-sans: "Source Sans 3 Variable"`; radio de tarjeta 12 px y degradado `#3A0000 → #A21D22`; e importar las fuentes `@fontsource-variable` en `src/react-app/main.tsx`
- [X] T008 [P] RNF06 / Constitución VI — Crear `src/react-app/styles/base.css` con anillo de foco visible (`:focus-visible`, 2 px, color `guinda-700`, desplazamiento de 2 px), tipografía base Source Sans 3 de 16 px y títulos en Source Serif 4; y fijar `<html lang="es-PE">` y `<title>Bienestar UNSCH</title>` en `index.html`
- [X] T009 RF01–RF06 / CU-01, CU-02, CU-03 · Constitución VII — Crear `vitest.config.ts` con dos proyectos: `worker` (`defineWorkersProject` de `@cloudflare/vitest-pool-workers`, lee `wrangler.jsonc`, `include: ["tests/worker/**/*.test.ts"]`, `setupFiles: ["tests/worker/setup.ts"]`, migraciones leídas con `readD1Migrations("migrations")`) y `ui` (`environment: "jsdom"`, `include: ["tests/ui/**/*.test.tsx"]`, `setupFiles: ["tests/ui/setup.ts"]`); crear `tests/worker/setup.ts` (`applyD1Migrations(env.DB, env.TEST_MIGRATIONS)`) y `tests/ui/setup.ts` (`@testing-library/jest-dom/vitest`)
- [X] T010 RNF07 — Definir los scripts de `package.json`: `dev`, `build`, `preview`, `test`, `lint`, `format`, `typecheck`, `check` (= `lint && typecheck && test`), `db:generate` (`drizzle-kit generate`), `db:migrate:local` (`wrangler d1 migrations apply DB --local`), `db:seed:local` (`wrangler d1 execute DB --local --file=seed/seed.sql`), `db:reset:local` (borra `.wrangler/state/v3/d1` y ejecuta migrate + seed) y `seed:generate` (`tsx scripts/generate-seed.ts`)
- [X] T011 [P] RNF03 / Constitución IV — Crear `.dev.vars.example` (`APP_ENV=local`, `DEMO_MODE=true`, sin secretos reales), añadir `.dev.vars`, `.wrangler/` y `node_modules/` a `.gitignore`, y crear `drizzle.config.ts` (`dialect: "sqlite"`, `schema: "src/worker/db/schema.ts"`, `out: "migrations"`)
- [X] T012 RNF07 — Comprobar la D1 local: `npm run db:migrate:local` se ejecuta sin errores con la carpeta `migrations/` vacía y `wrangler dev` expone el binding `DB`
- [X] T013 [P] RNF06 / Constitución VI — Crear el layout base estático (solo props, sin datos) en `src/react-app/layout/AppShell.tsx`, `Sidebar.tsx`, `Topbar.tsx` y `Breadcrumbs.tsx` según `diseno-ui.md`: barra lateral guinda de ~360 px con logo "UNSCH / Bienestar Universitario", menú con íconos Lucide y pie "UNSCH Fundada 1677 · Ayacucho, Perú · v{__APP_VERSION__}"; barra superior blanca con migas de pan, enlace externo "Mesa de Partes Virtual", campana y bloque de usuario con avatar de iniciales; por debajo de 1024 px la barra lateral se oculta y se abre como panel con un botón "Abrir menú"; enlace "Saltar al contenido" como primer elemento enfocable; regiones `nav`, `header` y `main`
- [X] T014 [P] RNF06 / Constitución VI — Crear los componentes base accesibles en `src/react-app/components/`: `Button.tsx`, `TextField.tsx` (label visible, error asociado con `aria-describedby` y `aria-invalid`), `PasswordField.tsx` (botón mostrar u ocultar con `aria-label` "Mostrar contraseña" / "Ocultar contraseña" y `aria-pressed`), `StatusChip.tsx` (texto + color, nunca solo color) y `EmptyState.tsx`
- [X] T015 [P] RNF06 / Constitución VI — Crear en `src/react-app/components/` los componentes `Dialog.tsx` (foco atrapado dentro, `Esc` cierra, el foco vuelve al control de origen, `role="dialog"` con `aria-labelledby`), `Tabs.tsx` (patrón ARIA de pestañas con flechas), `DataTable.tsx`, `Pagination.tsx` (texto "Mostrando X a Y de Z registros" y "Página X de Y" con `Intl.NumberFormat('es-PE')`) y `Toast.tsx` (`role="status"` / `aria-live`)

---

## Fase 2: Base común (Foundational)

**Propósito**: infraestructura que todas las historias necesitan: tipos y esquemas compartidos, base
de datos, seguridad de la API, servicios de contraseña, sesión, auditoría, correo simulado y enlaces.

**⚠️ CRÍTICO**: ninguna historia puede empezar antes de cerrar esta fase.

### Código compartido

- [X] T016 [P] RF01–RF06 / CU-01, CU-02, CU-03 · Constitución II / VII — Crear `src/shared/errors.ts` con los códigos y mensajes en español de la tabla de [contracts/README.md](./contracts/README.md) (`VALIDATION_ERROR`, `CURRENT_PASSWORD_INCORRECT`, `UNAUTHENTICATED`, `INVALID_CREDENTIALS` = "Correo electrónico o contraseña incorrectos", `FORBIDDEN`, `CSRF_REJECTED`, `ACCOUNT_SUSPENDED`, `ACCOUNT_INACTIVE`, `ACCOUNT_WITHOUT_ROLE`, `NOT_FOUND`, `DUPLICATE_VALUE`, `VERSION_CONFLICT`, `SELF_STATUS_CHANGE_FORBIDDEN`, `LAST_ACTIVE_ADMIN`, `ALREADY_ACTIVATED`, `LINK_INVALID`, `ACCOUNT_LOCKED`, `INTERNAL_ERROR`) y el tipo `ApiErrorBody`
- [X] T017 [P] RF03 / CU-03; RF04 / CU-02 · Constitución V — Escribir `tests/worker/datetime.test.ts`: un instante UTC se formatea en `America/Lima` con `es-PE` (fecha, hora y fecha-hora); medianoche UTC aparece como el día anterior a las 19:00 en Lima
- [X] T018 RF03 / CU-03; RF04 / CU-02 · Constitución V — Implementar `src/shared/datetime.ts` (`formatDate`, `formatTime`, `formatDateTime` con `timeZone: "America/Lima"`, `now()` en ms UTC) hasta que pase T017
- [X] T019 [P] RF03 / CU-03 — Crear `src/shared/roles.ts`: tipo `Role = "student" | "doctor" | "admin"`, etiquetas "Estudiante", "Médico", "Administrador"; `homePath` = `/inicio` para todos; menú por rol exactamente según FR-011 (Estudiante: Inicio, Mis Citas, Horarios Disponibles, Historial Clínico, Recetas Médicas, Mi Perfil; Médico: Inicio, Agenda de Citas, Historial Clínico, Mi Perfil; Administrador: Inicio, Panel Administrativo, Mi Perfil), cada ítem con `available: boolean` (en esta feature solo Inicio, Panel Administrativo y Mi Perfil están disponibles; el resto es "Próximamente")
- [X] T020 [P] RF02, RF04 / CU-01, CU-02 — Escribir `tests/worker/schemas.test.ts` para los esquemas compartidos, con los mensajes exactos de [data-model.md](./data-model.md#validaciones-compartidas-esquemas-zod-en-srcsharedschemas): correo (trim + minúsculas, termina en `@unsch.edu.pe`), contraseña nueva ("8–128 caracteres, al menos una letra y un número"), confirmación igual, DNI ("exactamente 8 dígitos"), teléfono (`^9\d{8}$`), código de estudiante ("exactamente 8 dígitos"), CMP ("4–6 dígitos"), motivo ("5–300 caracteres")
- [X] T021 RF02, RF04 / CU-01, CU-02 — Implementar `src/shared/schemas/common.ts`, `auth.ts`, `profile.ts` y `users.ts` con Zod (incluido el esquema discriminado por `role` de `CreateUserInput` de [users.openapi.yaml](./contracts/users.openapi.yaml)) hasta que pase T020

### Base de datos

- [X] T022 RF01, RF03 / CU-03 — Definir en `src/worker/db/schema.ts` (Drizzle) las tablas `usuario`, `estudiante`, `medico`, `administrador`, `especialidad` y `escuela_profesional` con las restricciones de [data-model.md](./data-model.md): `usuario.email` "NOT NULL, UNIQUE, en minúsculas"; `role` "`CHECK (role IN ('student','doctor','admin'))`"; `status` "`CHECK (status IN ('active','suspended','inactive'))`, por defecto `active`"; `dni` "NOT NULL, UNIQUE, `CHECK (length(dni) = 8)`"; `password_hash`, `password_salt` y `password_iterations` "NULL mientras la activación esté pendiente"; `failed_login_count` "NOT NULL, por defecto 0"; `version` "NOT NULL, por defecto 1"; `estudiante.student_code` "NOT NULL, UNIQUE, 8 dígitos"; `medico.cmp` "NOT NULL, UNIQUE, 4–6 dígitos"; `administrador.position` "NOT NULL, 2–80 caracteres"; `especialidad.name` UNIQUE y `bookable` 0/1; claves foráneas de los perfiles a `usuario.id`
- [X] T023 RF05, RF06 / CU-01, CU-02 — Añadir en `src/worker/db/schema.ts` las tablas `sesion` (`token_hash` "NOT NULL, UNIQUE"; `revoked_reason` "`CHECK IN ('logout','password_changed','password_reset','account_suspended','account_inactive')`"), `enlace_acceso` (`type` "`CHECK (type IN ('activation','reset'))`", `token_hash` UNIQUE, `used_at`, `superseded_at`), `preferencia_notificacion` (PK (`usuario_id`, `notification_type`), `notification_type` "`CHECK IN ('appointment_booked','appointment_cancelled','appointment_rescheduled','appointment_reminder','penalty')`", `email_enabled` "NOT NULL, 0/1, por defecto 1"), `correo_simulado` y `evento_seguridad` con los índices de data-model
- [X] T024 RF01, RF03 / CU-03; RNF05 · Constitución V — Escribir `tests/worker/db-constraints.test.ts`: falla insertar un correo que no termina en `@unsch.edu.pe`, un DNI de 7 dígitos, un `role` o `status` fuera del catálogo, un correo o DNI duplicado y un perfil con `usuario_id` inexistente; `UPDATE` y `DELETE` sobre `evento_seguridad` fallan (FR-034a)
- [X] T025 RF01, RF03 / CU-03; RNF05 · Constitución V — Generar `migrations/0000_initial.sql` con `npm run db:generate` y escribir a mano `migrations/0001_constraints_and_triggers.sql` con los `CHECK` que Drizzle no genere (dominio del correo, longitud del DNI), el índice `search_text COLLATE NOCASE` y los triggers `BEFORE UPDATE` / `BEFORE DELETE` con `RAISE(ABORT, 'evento_seguridad es de solo lectura')`; ejecutar hasta que pase T024
- [X] T026 [P] RF01, RF03 / CU-03; RNF05 · Constitución V — Crear `src/worker/db/client.ts` (`getDb(env)` con `drizzle(env.DB, { schema })`) y el helper `runBatch` para operaciones atómicas de varias tablas (research R9)

### Configuración, aplicación Hono y errores

- [X] T027 [P] RF02 / CU-01 — Escribir `tests/worker/config.test.ts`: `getConfig` acepta `APP_ENV` `local`/`demo`/`production`; rechaza `APP_ENV=production` con `DEMO_MODE=true`, y en ese caso toda petición a la API responde 500 sin publicar credenciales (FR-008, FR-036a, research R15)
- [X] T028 RF02 / CU-01 — Implementar `src/worker/env.ts` (tipo `Bindings` con `DB`, `APP_ENV`, `DEMO_MODE`; `getConfig`) hasta que pase T027
- [X] T029 RF03 / CU-03; RNF03, RNF04 · Constitución IV / VII — Escribir `tests/worker/app.test.ts`: ruta inexistente → 404 con `{ error: { code: "NOT_FOUND" } }`; `POST` sin `Origin` válido → 403 `CSRF_REJECTED`; error no previsto → 500 `INTERNAL_ERROR` sin detalles internos; error de Zod → 400 `VALIDATION_ERROR` con `fields`; respuestas con `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options` y `Referrer-Policy`; `GET /health` → 200 sin sesión con `{ status: "ok", version, environment }` (contrato `getHealth`)
- [X] T030 RF03 / CU-03; RNF03, RNF04 · Constitución IV / VII — Implementar `src/worker/errors.ts` (clase `AppError(code, status, fields?)`) y `src/worker/index.ts` (Hono con `basePath("/api/v1")`, `secureHeaders()` con CSP de mismo origen, `csrf()` con respuesta JSON `CSRF_REJECTED`, `onError` y `notFound` uniformes) y `src/worker/routes/health.ts` (`GET /health`) hasta que pase T029

### Contraseñas, sesiones y autorización

- [X] T031 [P] RF02 / CU-01 — Escribir `tests/worker/password.test.ts`: `hashPassword` usa PBKDF2-SHA256 con **3 000 iteraciones** (`PBKDF2_ITERATIONS`), sal aleatoria de 16 bytes distinta en cada llamada y clave de 32 bytes; `verifyPassword` acepta la correcta y rechaza la incorrecta; `needsRehash` es verdadero si las iteraciones guardadas difieren de la constante (research R2)
- [X] T032 RF02 / CU-01 — Implementar `src/worker/services/password.ts` con `crypto.subtle` y comparación en tiempo constante, más `hashDummy()` para igualar tiempos con correos inexistentes, hasta que pase T031
- [X] T033 [P] RF05 / CU-01 — Escribir `tests/worker/sessions.test.ts`: `createSession` devuelve un token de 32 bytes en base64url y guarda solo su SHA-256; `validateSession` rechaza sesiones revocadas o con `expires_at` vencido; la caducidad es 8 h desde la última actividad y `last_activity_at` solo se actualiza si pasaron más de 5 min; `revokeAllForUser(userId, reason, exceptSessionId?)`; la cookie es `__Host-bienestar_session` con `HttpOnly; Secure; SameSite=Lax; Path=/` y sin `Domain` (research R3)
- [X] T034 RF05 / CU-01 — Implementar `src/worker/services/sessions.ts` y `src/worker/services/cookies.ts` hasta que pase T033
- [X] T035 RF01–RF06 / CU-01, CU-02, CU-03 · Constitución VII — Crear `tests/worker/helpers.ts`: `createTestUser({ role, status, activated, password })` (inserta usuario + perfil + catálogos mínimos), `loginAs(user)` (devuelve la cookie), `apiFetch(path, { cookie, method, body })` con `Origin` válido, y `seedCatalogs()`
- [X] T036 [P] RF03 / CU-03 — Escribir `tests/worker/middleware.test.ts`: `requireSession` responde 401 `UNAUTHENTICATED` sin cookie, con token inválido o con sesión caducada; rechaza la sesión de un usuario que pasó a `suspended` o `inactive`; `requireRole("admin")` responde 403 `FORBIDDEN` a estudiante y médico
- [X] T037 RF03 / CU-03 — Implementar `src/worker/middleware/session.ts` (`requireSession`: carga la sesión y el usuario en el contexto) y `src/worker/middleware/role.ts` (`requireRole`) hasta que pase T036

### Auditoría, correo simulado y enlaces

- [X] T038 [P] RF02 / CU-01; RF03 / CU-03 — Escribir `tests/worker/audit.test.ts`: `recordEvent(type, { target, actor, detail })` guarda fecha, tipo y autores; rechaza claves de `detail` sensibles (`password`, `token`, `email`); `eventLabel(type)` devuelve la etiqueta en español de cada tipo del catálogo de data-model
- [X] T039 RF02 / CU-01; RF03 / CU-03 — Implementar `src/worker/services/audit.ts` (incluye `buildEventStatement` para usarlo dentro de un `batch`) hasta que pase T038
- [X] T040 [P] RF06 / CU-02 — Escribir `tests/worker/email.test.ts`: `OutboxEmailSender.send` guarda en `correo_simulado` destinatario, asunto, cuerpo y `contains_link`; las plantillas de activación y de restablecimiento incluyen el enlace `/activar?token=…` o `/restablecer?token=…`, la vigencia (72 h / 30 min) y nunca una contraseña (FR-035)
- [X] T041 RF06 / CU-02 — Implementar `src/worker/email/email-sender.ts` (interfaz `EmailSender`), `src/worker/email/outbox-email-sender.ts` y `src/worker/email/templates.ts` hasta que pase T040 (research R7)
- [X] T042 [P] RF06 / CU-02 — Escribir `tests/worker/links.test.ts`: `issueLink(userId, "activation" | "reset")` crea un token de 43 caracteres base64url, guarda su SHA-256, fija `expires_at` en +72 h o +30 min y marca `superseded_at` en los enlaces vigentes del mismo usuario y tipo; `findValidLink(token)` devuelve null si está usado, reemplazado o vencido
- [X] T043 RF06 / CU-02 — Implementar `src/worker/services/links.ts` hasta que pase T042 (research R6)

### Mecanismo compartido de fijar contraseña (lo usan US2 y US3)

- [X] T044 [P] RF06 / CU-02 — Escribir `tests/worker/set-password.test.ts` para `POST /auth/links/verify` y `POST /auth/set-password` de [auth.openapi.yaml](./contracts/auth.openapi.yaml): enlace válido → 200 con `type`, `email`, `expiresAt`; inválido → 410 `LINK_INVALID`; fijar contraseña con un enlace de activación fija `activated_at`; con uno de restablecimiento cambia la contraseña; en ambos casos marca `used_at`, actualiza `password_changed_at`, levanta el bloqueo (`failed_login_count = 0`, `locked_until = NULL`), revoca todas las sesiones y registra `PASSWORD_SET_VIA_LINK`, todo en un `batch`; reutilizar el enlace → 410; contraseña que no cumple la política o confirmación distinta → 400 con `fields`
- [X] T045 RF06 / CU-02 — Implementar `src/worker/routes/links.ts` y montarlo en `src/worker/index.ts` hasta que pase T044
- [X] T046 [P] RF06 / CU-02 — Crear `src/react-app/pages/SetPasswordPage.tsx` para `/activar` y `/restablecer`: verifica el token al cargar; si es inválido muestra "El enlace no es válido o ya caducó" con acceso a "Solicitar uno nuevo"; si es válido muestra el correo, los campos "Nueva contraseña" y "Confirmar contraseña" (con `PasswordField`), la política de contraseñas y, al terminar, lleva a `/login` con un mensaje de éxito

### Datos semilla y base del frontend

- [X] T047 RF01 / CU-03 — Crear `seed/seed-data.ts` con datos **ficticios** (constitución IV): las 5 especialidades de `requisitos.md` §8 con su `schedule_info` (Medicina General "Lun–Vie 08:00–18:00", Odontología "Lun–Vie 08:00–16:00", Psicología y Psicopedagogía "Lun–Sáb 08:30–17:00", Nutrición y Dietética "Lun, Mié, Vie 09:00–13:00", Tópico de Urgencias "Todos los días, 24 h, sin cita" con `bookable = 0`); ~10 escuelas profesionales con su facultad; 1 administrador (`admin.demo@unsch.edu.pe`), 4 médicos (uno por especialidad con `bookable = 1`, p. ej. `medico.general.demo@unsch.edu.pe`) y 10 estudiantes (`estudiante1.demo@unsch.edu.pe` … `estudiante10.demo@unsch.edu.pe`), todos activados, con DNI y códigos inventados y las contraseñas de [quickstart.md](./quickstart.md)
- [X] T048 RF01 / CU-03 — Crear `scripts/generate-seed.ts`, que lee `seed/seed-data.ts`, calcula los hashes PBKDF2 de 3 000 iteraciones con Web Crypto de Node y escribe `seed/seed.sql` (INSERT idempotentes); ejecutar `npm run seed:generate`, `npm run db:reset:local` y versionar `seed/seed.sql` (research R16)
- [X] T049 [P] RF02 / CU-01 — Crear `src/react-app/api/client.ts`: `apiFetch` con `credentials: "same-origin"` y JSON, que convierte las respuestas de error en `ApiError { status, code, message, fields }`; y registrar `QueryClientProvider` en `src/react-app/main.tsx`
- [X] T050 RF02 / CU-01; RF03 / CU-03 — Crear `src/react-app/router.tsx` con `createBrowserRouter`: rutas públicas `/login`, `/recuperar`, `/activar`, `/restablecer`; ruta protegida con `AppShell` que contiene `/inicio`, `/perfil` y `/admin`; páginas pendientes como componentes provisionales que se reemplazan en cada historia

**Punto de control**: base lista; `npm run check` en verde. Las historias pueden empezar.

---

## Fase 3: Historia de usuario 1 - Acceder al sistema según el rol (Prioridad: P1) 🎯 MVP

**Objetivo**: iniciar y cerrar sesión con el correo institucional, bloqueo tras 5 intentos, llegada al
inicio del rol dentro de la estructura institucional y panel "Accesos de Prueba" en demo
(RF02, RF05 / CU-01; RF03 / CU-03).

**Prueba independiente**: con los datos demo, ingresar con un usuario de cada rol, ver solo su menú,
probar credenciales erróneas, el bloqueo temporal y el cierre de sesión ([quickstart](./quickstart.md#1-acceso-por-rol-historia-1-p1)).

### Pruebas de la historia 1 (escribir primero; deben fallar)

- [X] T051 [P] [US1] RF02 / CU-01 — Escribir `tests/worker/auth-login.test.ts` para `POST /auth/login`: éxito → 200 con `user` y `homePath`, cookie con los atributos de research R3, evento `LOGIN_SUCCEEDED`; el mismo 401 `INVALID_CREDENTIALS` ("Correo electrónico o contraseña incorrectos") para correo inexistente, de otro dominio, contraseña incorrecta y activación pendiente; el correo se normaliza (mayúsculas y espacios); 403 `ACCOUNT_SUSPENDED`, `ACCOUNT_INACTIVE` o `ACCOUNT_WITHOUT_ROLE` (perfil del rol ausente, FR-003, CHK016) **solo** con contraseña correcta; con un correo inexistente se registra `LOGIN_FAILED` sin `target_usuario_id`, con `detail = {"reason":"unknown_account"}` y sin el correo
- [X] T052 [P] [US1] RF02 / CU-01 — Escribir `tests/worker/lockout.test.ts`: el 5.º fallo consecutivo responde 423 `ACCOUNT_LOCKED` con `retryAfterSeconds` ≈ 900 y registra `ACCOUNT_LOCKED`; durante el bloqueo, la contraseña correcta también recibe 423; al vencer los 15 minutos se puede ingresar; un ingreso correcto reinicia `failed_login_count`; tras vencer el bloqueo, un fallo más no vuelve a bloquear (`failed_login_count` = 1); el contador no caduca con el tiempo: 4 fallos con horas de diferencia y 1 fallo más bloquean la cuenta (FR-004, CHK001)
- [X] T053 [P] [US1] RF05 / CU-01 — Escribir `tests/worker/auth-session.test.ts`: `GET /auth/session` → 200 con sesión válida y 401 sin ella; `POST /auth/logout` → 204, revoca la sesión (`revoked_reason = 'logout'`), borra la cookie y registra `LOGOUT`; reutilizar el token después → 401; una sesión inactiva más de 8 h → 401; dos inicios de sesión del mismo usuario son válidos a la vez y cerrar uno no afecta al otro (FR-006, FR-007)
- [X] T054 [P] [US1] RF02 / CU-01 — Escribir `tests/worker/demo.test.ts`: `GET /demo/accounts` → 200 con 3 cuentas (una por rol) si `DEMO_MODE=true`, y 404 si `DEMO_MODE=false` (FR-008)
- [X] T055 [P] [US1] RF03 / CU-03 — Escribir `tests/worker/authorization-matrix.test.ts`, que recorre la matriz de [contracts/README.md](./contracts/README.md#matriz-de-permisos-chk013) como tabla de datos: cada ruta protegida responde 401 sin sesión y 403 con cada rol no autorizado; empezar con las rutas de US1 y ampliar la tabla en cada historia (SC-002)
- [X] T056 [P] [US1] RF02 / CU-01 — Escribir `tests/ui/LoginPage.test.tsx`: cada campo tiene label visible; credenciales incorrectas → se muestra el mensaje exacto, el campo de contraseña queda vacío y el correo se conserva; el bloqueo muestra los minutos restantes; el panel "Accesos de Prueba" autocompleta el formulario sin enviarlo y no aparece si la API de demo responde 404; el botón mostrar u ocultar contraseña tiene nombre accesible
- [X] T057 [P] [US1] RF03 / CU-03 — Escribir `tests/ui/Sidebar.test.tsx`: cada rol ve exactamente su menú de FR-011; los ítems no disponibles muestran "Próximamente", tienen `aria-disabled="true"` y no son enlaces navegables

### Implementación de la historia 1

- [X] T058 [US1] RF02 / CU-01 — Implementar `src/worker/services/lockout.ts` (registrar fallo, bloquear al 5.º, consultar bloqueo, reiniciar) hasta que pase T052
- [X] T059 [US1] RF02, RF05 / CU-01 — Implementar `src/worker/routes/auth.ts` con `POST /auth/login` (usa `hashDummy` si el correo no existe, research R5; re-hash si `needsRehash`), `POST /auth/logout` y `GET /auth/session`, y montarlo en `src/worker/index.ts` hasta que pasen T051 y T053
- [X] T060 [P] [US1] RF02 / CU-01 — Implementar `src/worker/routes/demo.ts` (lee las cuentas demo de `seed/seed-data.ts`, solo si `DEMO_MODE=true`) y montarlo, hasta que pase T054
- [X] T061 [US1] RF02, RF05 / CU-01 — Crear `src/react-app/api/session.ts` con `useSession`, `useLogin`, `useLogout` y `useDemoAccounts` (TanStack Query)
- [X] T062 [US1] RF02 / CU-01 — Implementar `src/react-app/pages/LoginPage.tsx` según `docs/contexto/ui/07-login.png`, sin barra lateral ni barra superior: tarjeta central con escudo, "FUNDADA EN 1677 • AYACUCHO, PERÚ", "Universidad Nacional de San Cristóbal de Huamanga", "Dirección de Bienestar Universitario", chip "SISTEMA INTEGRADO DE CITAS MÉDICAS", campo "Correo Institucional UNSCH" con la ayuda "Ingrese su cuenta @unsch.edu.pe provista por la universidad.", campo "Contraseña" con mostrar u ocultar, enlace "¿Olvidó su contraseña institucional?" a `/recuperar`, botón "Iniciar Sesión"; panel derecho "Portal Institucional de Salud", panel "Accesos de Prueba" (solo con cuentas demo) y "Horario de Atención Presencial" (Pabellón de Bienestar Universitario, Lunes a Viernes de 07:30 a 16:30 hrs.); mensajes de error y de bloqueo en `role="alert"`; hasta que pase T056
- [X] T063 [US1] RF03 / CU-03 — Conectar `src/react-app/layout/Sidebar.tsx` y `Topbar.tsx` con `useSession`: menú del rol desde `src/shared/roles.ts` con "Próximamente"; nombre, rol (y escuela, especialidad o cargo) e iniciales del usuario; botón "Cerrar sesión"; campana con el estado vacío "No tienes notificaciones" sin consultar la API (FR-013, FR-014, research R19); hasta que pase T057
- [X] T064 [US1] RF02 / CU-01; RF03 / CU-03 — Proteger las rutas en `src/react-app/router.tsx`: el `loader` de la ruta protegida consulta la sesión; sin sesión redirige a `/login?next=<ruta>`, aceptando en `next` solo rutas internas que empiecen por `/` y no por `//` (CHK008); con un rol no autorizado muestra `ForbiddenPage`; tras el login va a `next` si el rol puede verla y, si no, a `homePath`
- [X] T065 [P] [US1] RF02 / CU-01 — Implementar `src/react-app/pages/HomePage.tsx`: bienvenida con el nombre del usuario y accesos directos a las opciones disponibles de su menú (FR-015)
- [X] T066 [P] [US1] RF03 / CU-03 — Implementar `src/react-app/pages/ForbiddenPage.tsx` ("No tienes permiso para ver esta página", con un enlace a Inicio) y `src/react-app/pages/NotFoundPage.tsx`
- [X] T067 [US1] RF05 / CU-01 — Al cerrar sesión o recibir un 401 en cualquier llamada, vaciar la caché de TanStack Query y reemplazar el historial con `/login`, para que "Atrás" no muestre páginas protegidas, en `src/react-app/api/client.ts` y `src/react-app/api/session.ts`

**Punto de control**: US1 completa y demostrable sola (MVP).

---

## Fase 4: Historia de usuario 2 - Administrar usuarios y permisos (Prioridad: P2)

**Objetivo**: el administrador consulta, busca, crea (con enlace de activación), edita y cambia el
estado de los usuarios, consulta su historial de eventos y la bandeja de correo simulada
(RF01, RF03 / CU-03).

**Prueba independiente**: con el administrador demo, crear un estudiante, activarlo desde la bandeja
simulada, buscarlo, editarlo, suspenderlo, comprobar que no ingresa y reactivarlo
([quickstart](./quickstart.md#2-administración-de-usuarios-historia-2-p2)).

### Pruebas de la historia 2 (escribir primero; deben fallar)

- [X] T068 [P] [US2] RF03 / CU-03 — Escribir `tests/worker/admin-users-list.test.ts` para `GET /admin/users`: páginas de 10 con `meta` (`page`, `pageSize`, `total`, `totalPages`); filtro por `role`; `counts` (`all`, `student`, `doctor`, `admin`) con el filtro `q` aplicado; `q` busca por prefijo en DNI, código de estudiante, CMP y apellidos sin distinguir mayúsculas ni tildes ("quispe" encuentra "QUISPE HUAMÁN"); sin resultados → `items` vacío; cada fila con los campos de `UserRow` (incluido `activationPending`)
- [X] T069 [P] [US2] RF01 / CU-03 — Escribir `tests/worker/admin-users-create.test.ts` para `POST /admin/users`: crea estudiante, médico y administrador con los campos de cada rol; el usuario queda `active` con `activationPending = true` y no puede ingresar; en el mismo `batch` se crean el perfil, el enlace de activación de 72 h, el correo en `correo_simulado` y los eventos `USER_CREATED` y `ACTIVATION_LINK_SENT`; falta un campo del rol → 400 con `fields`; correo, DNI, código o CMP duplicados → 409 `DUPLICATE_VALUE` con `fields`; un médico con especialidad `bookable = 0` → 400; la respuesta nunca incluye contraseña ni token
- [X] T070 [P] [US2] RF01, RF03 / CU-03 — Escribir `tests/worker/admin-users-update.test.ts` para `GET` y `PATCH /admin/users/{id}`: edita los campos comunes y los del rol; ignora o rechaza `role`; con una `version` desactualizada → 409 `VERSION_CONFLICT`; duplicados → 409; registra `USER_UPDATED`; id inexistente → 404
- [X] T071 [P] [US2] RF03 / CU-03 — Escribir `tests/worker/admin-users-status.test.ts` para `POST /admin/users/{id}/status`: pasar a `suspended` o `inactive` exige un motivo de 5–300 caracteres, guarda `status_reason` y `status_changed_at`, revoca en el mismo `batch` todas las sesiones del usuario (con `revoked_reason` `account_suspended` o `account_inactive`) y registra `USER_STATUS_CHANGED`; volver a `active` permite ingresar con la contraseña anterior (FR-030, CHK011); sobre sí mismo → 409 `SELF_STATUS_CHANGE_FORBIDDEN`; sobre el último administrador activo → 409 `LAST_ACTIVE_ADMIN`; versión desactualizada → 409
- [X] T072 [P] [US2] RF01, RF03 / CU-03 — Escribir `tests/worker/admin-users-links.test.ts`: `POST /admin/users/{id}/activation-link` reemplaza el enlace anterior y responde 202, o 409 `ALREADY_ACTIVATED` si el usuario ya está activado; `POST /admin/users/{id}/reset-link` crea un enlace de 30 min, responde 202 y registra `RESET_LINK_SENT_BY_ADMIN`; ninguna respuesta contiene la contraseña ni el token (FR-032)
- [X] T073 [P] [US2] RF03 / CU-03 — Escribir `tests/worker/admin-security-events.test.ts` para `GET /admin/users/{id}/security-events`: eventos del usuario del más reciente al más antiguo, paginados de 10, con `typeLabel` en español, `actor` y `detail` sin datos sensibles; usuario inexistente → 404 (FR-034a)
- [X] T074 [P] [US2] RF01 / CU-03; RF06 / CU-02 — Escribir `tests/worker/admin-outbox.test.ts`: `GET /admin/outbox` lista los mensajes sin cuerpo, del más reciente al más antiguo; `GET /admin/outbox/{id}` devuelve el cuerpo y registra `OUTBOX_MESSAGE_OPENED` solo si `containsLink` es verdadero; id inexistente → 404 (FR-023)
- [X] T075 [P] [US2] RF01 / CU-03 — Escribir `tests/worker/admin-catalogs.test.ts`: `GET /admin/catalogs` devuelve las especialidades con `bookable` y las escuelas con su facultad
- [X] T076 [P] [US2] RF03 / CU-03 — Escribir `tests/ui/UsersSection.test.tsx`: pestañas Todos, Estudiantes, Médicos y Administradores con conteos; búsqueda sin resultados → "Usuario no encontrado"; paginación "Mostrando 1 a 10 de 14 892 registros" con formato es-PE; columnas Nombre completo (con correo), DNI / Código, Rol asignado, Escuela / Especialidad, Estado y Acciones; el estado y "Activación pendiente" se muestran como texto
- [X] T077 [P] [US2] RF03 / CU-03 — Escribir `tests/ui/StatusChangeDialog.test.tsx`: el diálogo nombra al usuario y la acción; el motivo es obligatorio para suspender o desactivar; el foco queda atrapado, `Esc` cierra y el foco vuelve al botón que lo abrió

### Implementación de la historia 2

- [X] T078 [US2] RF01, RF03 / CU-03 — Implementar `src/worker/services/users.ts`: `listUsers` (consulta con `search_text` por prefijo, conteos con `GROUP BY role`, `LIMIT/OFFSET` de 10; research R12), `createUser` (un `batch`: usuario, perfil, enlace, correo y eventos), `updateUser` (versión optimista; recalcula `search_text`), `changeStatus` (reglas de FR-030 y FR-031) y `getUserDetail`, hasta que pasen T068–T071
- [X] T079 [US2] RF01, RF03 / CU-03 — Implementar `src/worker/routes/admin-users.ts` (lista, creación, detalle, edición, estado, `activation-link`, `reset-link`, `security-events`) con `requireSession` + `requireRole("admin")`, hasta que pasen T068–T073
- [X] T080 [P] [US2] RF01 / CU-03; RF06 / CU-02 — Implementar `src/worker/routes/admin-outbox.ts` hasta que pase T074
- [X] T081 [P] [US2] RF01 / CU-03 — Implementar `src/worker/routes/admin-catalogs.ts` hasta que pase T075
- [X] T082 [US2] RF03 / CU-03 — Montar las rutas `/admin/*` en `src/worker/index.ts` y añadir sus filas a la tabla de `tests/worker/authorization-matrix.test.ts`
- [X] T083 [US2] RF01, RF03 / CU-03 — Crear `src/react-app/api/admin.ts` con los hooks de usuarios, catálogos, eventos y bandeja (TanStack Query, invalidación de la lista tras cada cambio)
- [X] T084 [US2] RF03 / CU-03 — Implementar `src/react-app/pages/AdminPanelPage.tsx` según FR-028a y `05-panel-admin-farmacia.png`: encabezado con degradado guinda "DIRECCIÓN DE BIENESTAR UNIVERSITARIO · UNSCH" y título "Panel de Control Administrativo", índice de secciones con enlaces a `#usuarios` y `#correo-simulado`; reemplaza el componente provisional de `/admin`
- [X] T085 [US2] RF03 / CU-03 — Implementar `src/react-app/pages/admin/UsersSection.tsx`: título "Gestión de Usuarios, Roles y Permisos Institucionales", buscador "Buscar por DNI, Código o Apellido...", botón "+ Nuevo Usuario", pestañas con conteos, `DataTable` y `Pagination`; por debajo de 768 px cada usuario se muestra como tarjeta apilada en lugar de fila (CHK037); hasta que pase T076
- [X] T086 [P] [US2] RF01 / CU-03 — Implementar `src/react-app/pages/admin/UserFormDialog.tsx` (crear y editar): selector de rol solo al crear; campos comunes y del rol con los esquemas de `src/shared/schemas/users.ts`; validación al salir del campo; errores del servidor (`fields`) en cada campo; conflicto de versión con la acción "Recargar datos"
- [X] T087 [P] [US2] RF03 / CU-03 — Implementar `src/react-app/pages/admin/StatusChangeDialog.tsx` (Suspender, Desactivar, Activar) sobre `Dialog`, con motivo obligatorio cuando corresponde, hasta que pase T077
- [X] T088 [P] [US2] RF03 / CU-03 — Implementar `src/react-app/pages/admin/SecurityEventsPanel.tsx` (panel lateral del ícono "historial": fecha y hora en Lima, tipo, autor y detalle, paginado, estado vacío "Sin eventos registrados")
- [X] T089 [US2] RF01, RF03 / CU-03 — Implementar las acciones por fila en `src/react-app/pages/admin/UserRowActions.tsx`, botones de solo ícono con `aria-label` y tooltip: Editar; Suspender o Activar según el estado; Desactivar; "Reenviar activación" (solo con activación pendiente); "Enviar enlace de restablecimiento" (solo activados); Historial (CHK043)
- [X] T090 [US2] RF01 / CU-03; RF06 / CU-02 — Implementar `src/react-app/pages/admin/OutboxSection.tsx`: lista de la bandeja de correo simulada (destinatario, asunto, fecha, ícono si contiene enlace) y vista del mensaje en un `Dialog`, con un aviso de que la apertura queda registrada

**Punto de control**: US1 y US2 funcionan; el alta de usuarios con activación se completa de punta a punta.

---

## Fase 5: Historia de usuario 3 - Recuperar la contraseña olvidada (Prioridad: P2)

**Objetivo**: solicitar un enlace de restablecimiento con respuesta neutra y fijar una contraseña
nueva con él (RF06 / CU-02).

**Prueba independiente**: solicitar la recuperación de un usuario demo, abrir el enlace desde la
bandeja simulada, fijar la contraseña, ingresar y comprobar que el enlace ya no sirve
([quickstart](./quickstart.md#3-recuperación-de-contraseña-historia-3-p2)). Depende de la bandeja
simulada de US2 para leer el enlace.

### Pruebas de la historia 3 (escribir primero; deben fallar)

- [X] T091 [P] [US3] RF06 / CU-02 — Escribir `tests/worker/password-reset-request.test.ts` para `POST /auth/password-reset`: siempre 202 con el mensaje exacto "Si el correo está registrado, recibirá un enlace para restablecer su contraseña.", exista o no la cuenta; para una cuenta activa y activada crea un enlace `reset` de 30 min, el correo en la bandeja y el evento `PASSWORD_RESET_REQUESTED`; para una cuenta con activación pendiente emite un enlace `activation`; para una cuenta suspendida o inactiva no envía nada; a partir de la 4.ª solicitud en una hora no genera correo (FR-021, research R5, CHK004); una solicitud nueva reemplaza el enlace anterior
- [X] T092 [P] [US3] RF06 / CU-02 — Escribir `tests/worker/password-reset-flow.test.ts` (integración): solicitar → leer el token de `correo_simulado` → `POST /auth/set-password` → el login con la contraseña nueva funciona y la anterior no → reutilizar el enlace → 410 `LINK_INVALID`; una cuenta bloqueada queda desbloqueada (FR-024)
- [X] T093 [P] [US3] RF06 / CU-02 — Escribir `tests/ui/ForgotPasswordPage.test.tsx`: campo de correo con label; tras enviar se muestra siempre el mensaje neutro; correo con formato inválido → error al salir del campo; enlace "Volver a iniciar sesión"

### Implementación de la historia 3

- [X] T094 [US3] RF06 / CU-02 — Añadir `POST /auth/password-reset` a `src/worker/routes/auth.ts`, con el límite de 3 solicitudes por hora contado en `enlace_acceso`, hasta que pasen T091 y T092
- [X] T095 [US3] RF06 / CU-02 — Implementar `src/react-app/pages/ForgotPasswordPage.tsx` en `/recuperar` (mismo estilo de tarjeta que el login), conectado a `useRequestPasswordReset` en `src/react-app/api/session.ts`, hasta que pase T093

**Punto de control**: US1, US2 y US3 funcionan.

---

## Fase 6: Historia de usuario 4 - Gestionar el perfil propio (Prioridad: P3)

**Objetivo**: "Mi Perfil" con las pestañas Información Personal, Seguridad y Notificaciones
(RF04 / CU-02).

**Prueba independiente**: cambiar el teléfono, la contraseña y las preferencias, cerrar sesión y
comprobar que persisten ([quickstart](./quickstart.md#4-perfil-propio-historia-4-p3)).

### Pruebas de la historia 4 (escribir primero; deben fallar)

- [X] T096 [P] [US4] RF04 / CU-02 — Escribir `tests/worker/me-profile.test.ts` para `GET` y `PATCH /me/profile`: devuelve solo los datos del usuario de la sesión, con los campos del rol y `passwordChangedAt`; `PATCH` acepta solo `phone` (`^9\d{8}$` o null) y rechaza con 400 cualquier otro campo (`additionalProperties: false`); no existe forma de indicar otro usuario (CHK014); registra `PROFILE_UPDATED`
- [X] T097 [P] [US4] RF04 / CU-02 — Escribir `tests/worker/me-password.test.ts` para `POST /me/password`: contraseña actual incorrecta → 400 `CURRENT_PASSWORD_INCORRECT` con `fields.currentPassword`; contraseña nueva que no cumple la política, igual a la actual o con confirmación distinta → 400; éxito → 204, actualiza `password_changed_at`, revoca las demás sesiones (`password_changed`) y mantiene la actual; registra `PASSWORD_CHANGED`
- [X] T098 [P] [US4] RF04 / CU-02 — Escribir `tests/worker/me-notification-preferences.test.ts`: `GET` devuelve los 5 tipos con `emailEnabled = true` por defecto; `PUT` con los 5 tipos los guarda y persisten; un tipo desconocido o una lista incompleta → 400
- [X] T099 [P] [US4] RF04 / CU-02 — Escribir `tests/ui/ProfilePage.test.tsx`: las tres pestañas siguen el patrón ARIA; los datos institucionales son de solo lectura; un teléfono inválido muestra el error al salir del campo; si falla el guardado aparece "Reintentar" y los datos ingresados se conservan; la pestaña Seguridad muestra la fecha del último cambio de contraseña en hora de Lima

### Implementación de la historia 4

- [X] T100 [US4] RF04 / CU-02 — Implementar `src/worker/routes/me.ts` (`GET/PATCH /me/profile`, `POST /me/password`, `GET/PUT /me/notification-preferences`) con `requireSession`, montarlo en `src/worker/index.ts` y añadir sus filas a `tests/worker/authorization-matrix.test.ts`, hasta que pasen T096–T098
- [X] T101 [P] [US4] RF04 / CU-02 — Crear `src/react-app/api/profile.ts` con los hooks del perfil, la contraseña y las preferencias
- [X] T102 [US4] RF04 / CU-02 — Implementar `src/react-app/pages/ProfilePage.tsx` en `/perfil` con `Tabs`: Información Personal (datos de solo lectura + teléfono editable), Seguridad (fecha del último cambio, contraseña actual, nueva y confirmación) y Notificaciones (un interruptor de correo por tipo, con nota de que los avisos dentro de la app no se pueden desactivar); hasta que pase T099

**Punto de control**: las cuatro historias funcionan de forma independiente.

---

## Fase 7: Pulido y verificación transversal

**Propósito**: criterios de éxito transversales, accesibilidad, rendimiento, seguridad y fidelidad
visual.

- [X] T103 [P] RF03 / CU-03 — Escribir `tests/worker/performance-search.test.ts`: con 15 000 usuarios insertados en la D1 de prueba, `GET /admin/users?q=…&page=…` responde en menos de 1 s (SC-007)
- [X] T104 [P] RF02 / CU-01 — Escribir `tests/worker/no-secrets.test.ts`: tras recorrer login, cambio y restablecimiento de contraseña, ninguna respuesta de la API, fila de `correo_simulado` ni `detail` de `evento_seguridad` contiene una contraseña en texto legible (SC-011, FR-035)
- [X] T105 RF03 / CU-03 — Revisar que `tests/worker/authorization-matrix.test.ts` cubra las 24 operaciones de [contracts/README.md](./contracts/README.md) y completar las filas que falten (SC-002)
- [X] T106 RNF06 / Constitución VI — Revisar la accesibilidad (WCAG 2.1 AA) del login, la recuperación, la página de fijar contraseña, el perfil, el panel administrativo y sus diálogos: recorrido solo con teclado, foco visible, labels y mensajes asociados, `lang="es-PE"`, enlace para saltar al contenido, y contraste de `#5D0104` sobre `#F7E8EB`, `#B00000` sobre `#FFFFFF` y de los ítems "Próximamente" (≥ 4,5:1 en texto normal); ajustar solo con tokens (SC-009)
- [X] T107 RNF06 / Constitución VI — Revisar la adaptabilidad a 375, 768, 1024 y 1440 px de todas las pantallas de la feature: sin desplazamiento horizontal de la página, barra lateral colapsada en móvil y tabla de usuarios como tarjetas (SC-008)
- [X] T108 RF01–RF06 / CU-01, CU-02, CU-03 · Constitución VII — Ejecutar `npm run check` y corregir todos los errores de lint, tipos y pruebas sin desactivar reglas ni pruebas
- [X] T109 RF01–RF06 / CU-01, CU-02, CU-03 — Recorrer todos los escenarios de [quickstart.md](./quickstart.md) en local con `npm run db:reset:local` y `npm run dev`, y anotar cualquier desviación como tarea de corrección
- [ ] T110 RF02 / CU-01; RNF07 · Constitución III, IX — Comprobar el costo de CPU en Cloudflare durante el primer despliegue manual de la instancia demo (`*.workers.dev`), que es el aprovisionamiento inicial de `docs/PROMPTS.md` Fase 3.1 y la única excepción manual al principio IX (si la instancia ya existe, subir una versión de vista previa con `npx wrangler versions upload` sin promoverla y probar en su URL): iniciar sesión 20 veces seguidas y verificar que ninguna petición falla con el error 1102 (research R2; si falla, bajar `PBKDF2_ITERATIONS` en `src/worker/services/password.ts` y regenerar `seed/seed.sql`)
- [X] T111 RNF01 / Constitución VI — Verificación visual: comparar `/login` con `docs/contexto/ui/07-login.png` y `/admin#usuarios` con la sección "Gestión de Usuarios, Roles y Permisos" de `docs/contexto/ui/05-panel-admin-farmacia.png` (colores, tipografía, espaciados, componentes y textos), con las excepciones documentadas en la spec (sin conmutador de rol, avatar con iniciales, sin "Sincronizar SGA", pestaña "Administradores" en lugar de "Personal Bienestar"); listar las diferencias en `specs/001-base-access-user-admin/visual-review.md` y corregirlas usando solo tokens

---

## Dependencias y orden de ejecución

### Dependencias entre fases

- **Fase 1 (Andamiaje)**: sin dependencias.
- **Fase 2 (Base común)**: depende de la Fase 1; **bloquea** todas las historias.
- **Fase 3 (US1, P1)**: depende de la Fase 2. Es el MVP.
- **Fase 4 (US2, P2)**: depende de la Fase 2 y de US1, porque sus pantallas requieren iniciar sesión como administrador.
- **Fase 5 (US3, P2)**: depende de la Fase 2 y de US1. Su prueba manual lee el enlace en la bandeja simulada de US2; las pruebas automáticas (T091, T092) no dependen de US2.
- **Fase 6 (US4, P3)**: depende de la Fase 2 y de US1.
- **Fase 7 (Pulido)**: depende de todas las historias.

### Dentro de cada historia

- Las pruebas se escriben primero y deben fallar.
- Servicios → rutas del Worker → hooks de API → páginas.
- `src/worker/routes/auth.ts` lo modifican T059 (US1) y T094 (US3), así que van en secuencia.
- `src/worker/index.ts` lo modifican T030, T045, T059, T060, T082 y T100: no paralelizar esas tareas entre sí.

### Gráfico de historias

```text
Fase 1 → Fase 2 → US1 (MVP) ─┬─→ US2 ──→ (prueba manual de US3)
                             ├─→ US3
                             └─→ US4
                                    └──→ Fase 7
```

---

## Ejemplos de ejecución en paralelo

### Fase 2

```text
T016 src/shared/errors.ts · T017 tests/worker/datetime.test.ts · T019 src/shared/roles.ts · T020 tests/worker/schemas.test.ts
T031 tests/worker/password.test.ts · T033 tests/worker/sessions.test.ts · T038 tests/worker/audit.test.ts · T040 tests/worker/email.test.ts · T042 tests/worker/links.test.ts
```

### Historia 1

```text
Pruebas: T051 auth-login · T052 lockout · T053 auth-session · T054 demo · T055 authorization-matrix · T056 LoginPage · T057 Sidebar
Después: T060 routes/demo.ts · T065 HomePage · T066 Forbidden/NotFound
```

### Historia 2

```text
Pruebas: T068–T077 (cada una en su propio archivo)
Después de T083: T086 UserFormDialog · T087 StatusChangeDialog · T088 SecurityEventsPanel
```

### Historias 3 y 4 (después de US1, en paralelo si hay dos personas)

```text
Persona A: T091 → T092 → T093 → T094 → T095
Persona B: T096 → T097 → T098 → T099 → T100 → T101 → T102
```

---

## Estrategia de implementación

### MVP primero (solo US1)

1. Fase 1 + Fase 2.
2. Fase 3 (US1).
3. **Parar y validar**: escenarios 1.1–1.5 del quickstart. Si conviene, desplegar en demo y hacer T110
   antes de seguir, para confirmar el costo de CPU.

### Entrega incremental

1. Base lista → US1 (MVP) → US2 (alta de usuarios) → US3 (recuperación) → US4 (perfil) → Pulido.
2. Cada historia se valida con su prueba independiente antes de pasar a la siguiente.
3. Un commit por tarea o grupo lógico, con Conventional Commits en inglés (p. ej. `feat(auth): add login endpoint with lockout`).

---

## Notas

- `[P]` = archivos distintos y sin dependencias pendientes.
- Las pruebas deben fallar antes de implementar (TDD).
- `npm run check` en verde al cerrar cada fase.
- Los datos de semilla y de prueba son siempre ficticios (constitución IV).
- Total: 111 tareas (Andamiaje 15 · Base común 35 · US1 17 · US2 23 · US3 5 · US4 7 · Pulido 9).
