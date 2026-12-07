# Plan de implementación: Base del sistema, acceso y administración de usuarios

**Rama**: `001-base-access-user-admin` | **Fecha**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Entrada**: especificación de la feature en `specs/001-base-access-user-admin/spec.md`, stack fijado
por los analistas en el prompt 001-d de `docs/PROMPTS.md`.

## Resumen

La feature 001 construye la base de la aplicación: inicio y cierre de sesión con correo
`@unsch.edu.pe`, separación por rol (Estudiante, Médico, Administrador), estructura institucional
común, perfil propio, recuperación de contraseña y administración de usuarios, con datos demo
ficticios (CU-01, CU-02, CU-03; RF01–RF06).

Enfoque técnico: un único Cloudflare Worker creado con la plantilla `vite-react-template`, que sirve
la SPA en React 19 como Static Assets y atiende la API Hono en `/api/v1/*`. Los datos van en D1 con
Drizzle. La autenticación es propia: PBKDF2 con Web Crypto y sesiones con estado en D1 a través de
una cookie `__Host-` HttpOnly. El correo pasa por una interfaz con un adaptador simulado (bandeja en
D1). Las decisiones y riesgos están en [research.md](./research.md). Por decisión de los analistas
todo debe ser gratuito, así que el número de iteraciones de PBKDF2 se ajusta para caber en los 10 ms
de CPU del plan gratuito (R2).

## Contexto técnico (Technical Context)

**Lenguaje/versión**: TypeScript 5.x en modo `strict` (frontend, Worker y código compartido); Node.js
20 LTS o superior para las herramientas.

**Dependencias principales**: Hono 4 (`@hono/zod-validator`, middlewares `csrf` y `secureHeaders`);
Zod; Drizzle ORM (`drizzle-orm/d1`) y `drizzle-kit`; React 19; React Router 7 (modo de datos);
TanStack Query 5; Tailwind CSS 4 (`@tailwindcss/vite`); `lucide-react`; `@fontsource-variable/source-serif-4`
y `@fontsource-variable/source-sans-3`; `@cloudflare/vite-plugin` y Wrangler. Se usan las versiones
estables que fije la plantilla al crear el proyecto.

**Almacenamiento**: Cloudflare D1 (binding `DB`), con migraciones SQL versionadas en `/migrations` y
seed en `seed/seed.sql` (solo local y demo).

**Pruebas**: Vitest con dos proyectos: `worker` (`@cloudflare/vitest-pool-workers`, D1 local con
migraciones aplicadas) y `ui` (`jsdom` + Testing Library).

**Plataforma de destino**: Cloudflare Workers, plan gratuito (10 ms de CPU por petición, 100 000
peticiones al día, 3 MB de Worker comprimido). Navegadores de escritorio y móviles actuales.

**Tipo de proyecto**: aplicación web: SPA y API en un único Worker.

**Objetivos de rendimiento**: búsqueda y paginación de usuarios en menos de 1 s con 15 000 usuarios
(SC-007); llegar al inicio del rol en menos de 30 s (SC-001); p95 de la API < 500 ms y LCP < 2,5 s en
4G (RNF02).

**Restricciones**: costo cero (plan gratuito, sin servicios de pago); 10 ms de CPU por petición,
por lo que PBKDF2 usa pocas iteraciones (3 000, constante `PBKDF2_ITERATIONS`, R2); sin transacciones interactivas en D1 (se usa `batch`); sin
servicios de pago (correo simulado); WCAG 2.1 AA; de 375 px a 1440 px.

**Escala/alcance**: hasta ~15 000 usuarios (población del prototipo); 8 pantallas: login,
recuperar contraseña, fijar contraseña, inicio por rol, perfil (3 pestañas), panel administrativo
(usuarios + bandeja simulada), acceso denegado y página no encontrada; 24 operaciones de API.

## Verificación de la constitución (Constitution Check)

*Puerta: debe pasar antes de la Fase 0 y volver a evaluarse después de la Fase 1.*

| Principio | Cómo lo cumple este plan | Estado |
|---|---|---|
| I. Spec-Driven | Spec aprobada y clarificada; cada requisito trazado a RF/CU; `tasks.md` citará RF/CU en cada tarea. | ✅ |
| II. Idioma | Interfaz, mensajes de error de la API y documentación en español (Perú); código, rutas, columnas y commits en inglés; tablas con nombres de entidad del dominio (data-model, Convenciones). | ✅ |
| III. Plataforma única Cloudflare | Un Worker con Static Assets y D1; sin Cron en esta feature (no se necesita); correo detrás de `EmailSender` con adaptador simulado por defecto. Iteraciones de PBKDF2 reducidas para caber en el límite de CPU del plan gratuito (R2). | ✅ |
| IV. Seguridad y privacidad | PBKDF2 con Web Crypto y sal por usuario (R2); cookie `__Host-` HttpOnly/Secure/SameSite=Lax con token guardado como hash (R3); `requireSession` + `requireRole` en cada ruta y matriz de permisos (R8, contracts/README); `/me/*` sin identificadores; secretos solo con `wrangler secret`, `.dev.vars` ignorado; seed ficticio solo en local/demo y bloqueo de arranque si `production` + `DEMO_MODE` (R15). | ✅ |
| V. Integridad de datos | Reglas en el Worker; FK, `UNIQUE`, `CHECK`, triggers de solo lectura en auditoría; `batch` atómico para operaciones multi-tabla; control de versión optimista (R13); fechas en ms UTC y presentación en America/Lima (R14). | ✅ |
| VI. Fidelidad visual y accesibilidad | Tokens de `diseno-ui.md` en `@theme` de Tailwind con la paleta por defecto eliminada; fuentes Source Serif 4 / Source Sans 3; layout de la barra lateral y la barra superior según los prototipos; `eslint-plugin-jsx-a11y`; foco visible, labels y teclado; tarea final de verificación visual contra `07-login.png` y `05-panel-admin-farmacia.png`. | ✅ |
| VII. Calidad verificable | TypeScript `strict`; esquemas Zod compartidos en `src/shared`; pruebas por regla y endpoint, incluida la matriz de autorización; `npm run check` = lint + typecheck + test. | ✅ |
| VIII. Simplicidad | Solo las dependencias fijadas por los analistas más tres complementos justificados (ver abajo); sin librería de formularios ni servicios externos; sin endpoint de notificaciones hasta la feature 004. | ✅ |
| IX. Flujo Git | Rama `001-base-access-user-admin` creada para la feature; PR hacia `main` con checklist; Conventional Commits. El despliegue automático se configura en la Fase 3 de `PROMPTS.md`. | ✅ |

**Dependencias añadidas al stack de los analistas** (constitución VIII):

| Dependencia | Por qué | Alternativa descartada |
|---|---|---|
| `@hono/zod-validator` | Conecta los esquemas Zod compartidos con las rutas Hono sin código propio. | Validar a mano en cada ruta (duplicación y errores). |
| `@fontsource-variable/source-serif-4` y `source-sans-3` | Autoalojar las fuentes exigidas: sin peticiones a terceros y CSP de mismo origen. | Google Fonts por CDN. |
| `eslint-plugin-jsx-a11y` | Detecta en el lint errores de accesibilidad (labels, roles, foco) que exige el principio VI. | Solo revisión manual. |

**Resultado de la puerta (antes de la Fase 0)**: PASA, sin violaciones que justificar.

**Reevaluación después de la Fase 1** (data-model, contratos, quickstart): PASA. El diseño no
introduce servicios fuera de Cloudflare ni dependencias adicionales. Toda ruta tiene un rol declarado
en la matriz y los datos de demo están aislados de producción. Las iteraciones de PBKDF2 se
reducen por decisión de los analistas (R2); no viola el principio IV, que no fija un número.

## Estructura del proyecto (Project Structure)

### Documentación (esta feature)

```text
specs/001-base-access-user-admin/
├── spec.md              # Especificación (/speckit.specify + /speckit.clarify)
├── plan.md              # Este archivo
├── research.md          # Fase 0: decisiones y riesgos
├── data-model.md        # Fase 1: tablas, estados y validaciones
├── quickstart.md        # Fase 1: cómo correr y validar en local
├── contracts/           # Fase 1: OpenAPI 3.1 (auth, profile, users) + matriz de permisos
├── checklists/          # requirements.md (spec) y security-a11y-ui.md (revisión)
└── tasks.md             # Fase 2 (/speckit.tasks; no lo crea este comando)
```

### Código fuente (raíz del repositorio)

```text
wrangler.jsonc               # Worker, assets (SPA + run_worker_first ["/api/*"]), D1 "DB", vars
vite.config.ts               # React + Tailwind + Cloudflare Vite plugin; define de la versión
vitest.config.ts             # proyectos "worker" (pool workers) y "ui" (jsdom)
drizzle.config.ts            # esquema → /migrations
eslint.config.js · .prettierrc · tsconfig*.json
.dev.vars.example            # APP_ENV, DEMO_MODE (sin secretos reales)
index.html

migrations/                  # SQL versionado (drizzle-kit + SQL manual para triggers/índices)
seed/
├── seed-data.ts             # usuarios demo ficticios, especialidades, escuelas
└── seed.sql                 # generado por scripts/generate-seed.ts (con hashes PBKDF2)
scripts/
└── generate-seed.ts

src/
├── shared/                  # usado por el Worker y por la SPA
│   ├── schemas/             # Zod: auth, profile, users, common
│   ├── errors.ts            # códigos de error y mensajes en español
│   ├── roles.ts             # etiquetas de rol, menú por rol, página de inicio por rol
│   └── datetime.ts          # formateo America/Lima
├── worker/                  # API Hono
│   ├── index.ts             # app, onError, csrf, secureHeaders, montaje de rutas
│   ├── env.ts               # tipos de bindings y validación de configuración (R15)
│   ├── db/                  # schema.ts (Drizzle), client.ts
│   ├── middleware/          # session.ts (requireSession), role.ts (requireRole)
│   ├── services/            # password.ts, sessions.ts, lockout.ts, links.ts, users.ts, audit.ts
│   ├── email/               # email-sender.ts (puerto), outbox-email-sender.ts, templates.ts
│   └── routes/              # health, demo, auth, me, admin-users, admin-outbox, admin-catalogs
└── react-app/               # SPA
    ├── main.tsx · router.tsx
    ├── styles/              # tokens.css (@theme con tokens de diseno-ui.md), base.css
    ├── api/                 # cliente fetch, hooks de TanStack Query
    ├── layout/              # AppShell, Sidebar, Topbar, Breadcrumbs, NotificationBell
    ├── components/          # Button, TextField, PasswordField, Dialog, Tabs, DataTable,
    │                        # Pagination, StatusChip, Toast, EmptyState
    └── pages/               # Login, ForgotPassword, SetPassword, Home, Profile,
                             # AdminPanel (UsersSection, OutboxSection), Forbidden, NotFound

tests/
├── worker/                  # pruebas de API y reglas (D1 local): auth, lockout, sessions,
│                            # links, me, admin-users, outbox, authorization-matrix, datetime
└── ui/                      # Testing Library: LoginPage, UsersSection, ConfirmDialog, Sidebar
```

**Decisión de estructura**: se conserva la organización de la plantilla `vite-react-template`
(`src/react-app` para la SPA y `src/worker` para el Worker) y se añade `src/shared`, que importan
ambos para los esquemas, errores y utilidades comunes. Las pruebas van en `tests/`, separadas por
proyecto de Vitest. Es un solo paquete npm y un solo Worker (constitución III y VIII).

## Seguimiento de complejidad (Complexity Tracking)

Sin violaciones de la constitución que justificar.

| Riesgo (no violación) | Seguimiento |
|---|---|
| Hash más débil por usar pocas iteraciones de PBKDF2 (aceptado por los analistas: datos ficticios, costo cero) | Comprobación de CPU en la instancia demo (T110: 20 inicios de sesión sin error 1102); la constante permite subirlo si cambia el plan (research R2). |

## Puntos abiertos para los analistas

Las interpretaciones del plan sobre CHK001 (el contador de intentos no caduca con el tiempo), CHK004
(3 solicitudes de recuperación por hora), CHK006 (varias sesiones simultáneas), CHK011 (reactivar
conserva la contraseña) y CHK016 ("sin rol" = falta la ficha del rol) ya están en la spec
(Clarificaciones y FR-003, FR-004, FR-007, FR-021, FR-030). CHK003 (riesgo de bloqueo intencional)
queda como riesgo aceptado en research R5. Siguen abiertos, sin respuesta en el plan: CHK005
(duración máxima absoluta de la sesión) y CHK020 (conservación de la bandeja simulada y de los
eventos).
