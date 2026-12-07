# Investigación (Fase 0): Base del sistema, acceso y administración de usuarios

**Feature**: `001-base-access-user-admin` · **Fecha**: 2026-12-06 · **Plan**: [plan.md](./plan.md)

Cada decisión sigue el formato Decisión / Justificación / Alternativas consideradas. El stack lo fijan
los analistas en el prompt de `/speckit.plan` (001-d); aquí se resuelven los puntos abiertos y los
riesgos de usar ese stack en el plan gratuito de Cloudflare Workers.

---

## R1. Plantilla base y enrutamiento entre SPA y API

- **Decisión**: crear el proyecto con la plantilla oficial `vite-react-template`
  (`npm create cloudflare@latest -- --template=cloudflare/templates/vite-react-template`), que trae
  React + Vite + Hono y el Cloudflare Vite plugin. En `wrangler.jsonc`:
  `"assets": { "not_found_handling": "single-page-application", "run_worker_first": ["/api/*"] }`.
- **Justificación**: un único Worker sirve la SPA y la API (constitución III). `run_worker_first`
  acepta un arreglo de patrones desde 2025; con `/api/*` el Worker atiende la API antes que la
  regla de SPA, lo que evita que una navegación directa a `/api/...` devuelva el `index.html`
  (problema conocido de la plantilla, issue `workers-sdk#8879`).
- **Alternativas**: `run_worker_first: true` (todas las peticiones pasan por el Worker y gastan CPU y
  cuota diaria también en los recursos estáticos: rechazada); Pages + Functions (dos productos y
  configuración aparte: rechazada por la constitución III).

## R2. Hash de contraseñas en el plan gratuito

- **Decisión de los analistas (2026-12-06)**: costo cero es prioritario sobre la fortaleza del hash.
  La aplicación es académica, con datos ficticios y casi sin usuarios, así que se acepta bajar el
  número de iteraciones para quedar dentro del plan gratuito. Esto reemplaza el "≥ 100 000" del
  prompt 001-d. No requiere enmendar la constitución: el principio IV exige PBKDF2 con Web Crypto y
  sal por usuario, pero no fija un número de iteraciones, y el principio III exige el plan gratuito.
- **Decisión técnica**: PBKDF2-HMAC-SHA256 con Web Crypto (`crypto.subtle.deriveBits`), sal aleatoria
  de 16 bytes por usuario y clave derivada de 32 bytes. Número de iteraciones **configurable**
  (constante `PBKDF2_ITERATIONS`), fijada en **3 000** por decisión de los analistas. Se
  guardan el algoritmo, las iteraciones, la sal y el hash en columnas separadas: si algún día se pasa
  a un plan con más CPU, basta subir la constante y cada contraseña se vuelve a calcular en el
  siguiente ingreso correcto. La comparación se hace en tiempo constante.
- **Contexto**: el plan gratuito permite **10 ms de CPU por petición**, y el runtime de Workers además
  limita PBKDF2 a un máximo de 100 000 iteraciones (issue `workerd#1346`). Solo tres operaciones
  ejecutan el hash: iniciar sesión, fijar contraseña (activación o restablecimiento) y cambiar
  contraseña. En local (`wrangler dev`) el límite de CPU **no** se aplica, así que hay que medirlo
  desplegado.
- **Verificación**: con 3 000 iteraciones el hash debería costar pocos milisegundos de CPU, con
  margen frente al límite de 10 ms. No hace falta un *spike* aparte: basta la comprobación previa al
  despliegue de `quickstart.md` (20 inicios de sesión seguidos en la instancia demo sin el error
  1102).
- **Riesgo aceptado**: con pocas iteraciones, si alguien robara la base de datos podría adivinar
  contraseñas débiles más rápido. Con datos ficticios y contraseñas de demostración, el impacto es
  mínimo.
- **Alternativas**: Argon2id o scrypt compilados a WASM (más costosos en CPU que PBKDF2 nativo y
  añaden dependencias: rechazadas); bcrypt en JavaScript (mucho más lento: rechazado); Workers Paid
  para mantener 100 000 iteraciones (tiene costo: rechazado por los analistas).

## R3. Sesiones

- **Decisión**: sesión con estado en D1. Al iniciar sesión se generan 32 bytes aleatorios
  (`crypto.getRandomValues`), se envían al navegador en la cookie `__Host-bienestar_session`
  (`HttpOnly; Secure; SameSite=Lax; Path=/`, sin `Domain`) y en D1 solo se guarda su SHA-256.
  La caducidad es deslizante: 8 horas desde la última actividad (FR-007). Para no escribir en D1 en
  cada petición, `last_activity_at` solo se actualiza si pasaron más de 5 minutos desde la anterior.
  Cerrar sesión, suspender, desactivar, cambiar o restablecer la contraseña marcan `revoked_at` en las
  sesiones afectadas (FR-006, FR-017, FR-024, FR-030). Siempre se emite un token nuevo al autenticar
  (sin reutilizar identificadores: CHK007).
- **Justificación**: cumple la constitución IV (cookie HttpOnly/Secure/SameSite=Lax, token nunca
  accesible desde JavaScript) y permite invalidar la sesión de inmediato, cosa que un JWT sin estado
  no permite. Guardar solo el hash evita que una filtración de la base exponga sesiones válidas.
- **Alternativas**: JWT firmado sin estado (no se puede revocar al instante: rechazado); KV para
  sesiones (consistencia eventual de hasta 60 s, incompatible con la revocación inmediata: rechazado).
- **Nota**: el prefijo `__Host-` exige `Secure`; los navegadores tratan `http://localhost` como
  contexto seguro, así que funciona en local.

## R4. Protección CSRF y cabeceras de seguridad

- **Decisión**: además de `SameSite=Lax`, el middleware `csrf()` de Hono verifica el encabezado
  `Origin` en todas las peticiones que modifican datos, y `secureHeaders()` añade CSP, `X-Frame-Options`,
  `Referrer-Policy` y `Strict-Transport-Security`. La CSP solo permite recursos del mismo origen
  (las fuentes se sirven localmente, ver R10).
- **Justificación**: defensa en profundidad con middlewares que ya incluye Hono (sin dependencias
  nuevas).
- **Alternativas**: token CSRF sincronizado (más complejo y redundante con `SameSite` + `Origin`).

## R5. Bloqueo por intentos fallidos, enumeración de cuentas y abuso

- **Decisión**:
  - Contador `failed_login_count` y `locked_until` en `usuario`. El 5.º fallo consecutivo fija
    `locked_until = ahora + 15 min` (FR-004); un ingreso correcto o un restablecimiento reinician
    ambos (FR-024). El contador no tiene ventana temporal: solo lo reinicia un acceso correcto o el fin
    de un bloqueo (CHK001, recogido en FR-004).
  - Cuando el correo no existe se ejecuta igualmente una derivación PBKDF2 contra un hash ficticio,
    para que el tiempo de respuesta sea similar (casos límite de la spec; CHK010).
  - El mensaje de bloqueo (HTTP 423 con `retryAfterSeconds`) solo se muestra para cuentas existentes,
    lo que revela su existencia; se acepta porque el correo institucional sigue un formato conocido y
    el bloqueo es lo que protege contra la fuerza bruta (CHK003, riesgo de bloqueo intencional
    aceptado: la recuperación de contraseña levanta el bloqueo).
  - Recuperación de contraseña: máximo 3 solicitudes por cuenta por hora. Las solicitudes que exceden
    el límite reciben la misma respuesta neutra pero no generan correo (CHK004).
- **Justificación**: cumple FR-002 a FR-004 y FR-021 solo con D1, sin servicios adicionales.
- **Alternativas**: el binding de Rate Limiting de Workers (límites por clave, pero no es necesario
  para estas reglas, que son por cuenta y requieren estado persistente: descartado por YAGNI);
  Turnstile en el login (servicio externo adicional: fuera de alcance).

## R6. Enlaces de activación y de restablecimiento

- **Decisión**: una sola tabla `enlace_acceso` con `type` (`activation`: 72 h; `reset`: 30 min).
  El token tiene 32 bytes aleatorios en base64url y se guarda su SHA-256. Al emitir uno nuevo, los
  enlaces vigentes del mismo usuario y tipo se marcan `superseded_at`. Al usarse, se marca `used_at`
  en el mismo *batch* que actualiza la contraseña, revoca las sesiones y registra el evento. Un único
  endpoint (`POST /api/v1/auth/set-password`) atiende ambos tipos. Si un usuario con activación
  pendiente pide recuperar la contraseña, se emite un enlace de activación (casos límite de la spec).
- **Justificación**: un solo mecanismo cubre FR-022, FR-027 y FR-032, con atomicidad (constitución V).
- **Alternativas**: tokens firmados sin estado (no se pueden invalidar al usarlos ni al emitir uno
  nuevo: rechazados).

## R7. Envío de correo: puerto y adaptador simulado

- **Decisión**: interfaz `EmailSender { send(message) }` con el adaptador `OutboxEmailSender`, que
  guarda el mensaje en la tabla `correo_simulado`. Es el único adaptador en la feature 001. La lista
  de la bandeja no incluye el cuerpo; abrir un mensaje (`GET /api/v1/admin/outbox/{id}`) devuelve el
  cuerpo y registra el evento `OUTBOX_MESSAGE_OPENED` si contiene un enlace (FR-023).
- **Justificación**: la constitución III exige que los servicios de pago (Cloudflare Email Service
  requiere Workers Paid y un dominio verificado) queden detrás de una interfaz con modo simulado. El
  adaptador real se agrega en la feature 004 sin cambiar a quien llama.
- **Alternativas**: registrar los correos en la consola del Worker (no es consultable por el
  administrador: rechazado).

## R8. Autorización

- **Decisión**: el middleware `requireSession` carga la sesión y el usuario en el contexto de Hono;
  `requireRole('admin')` protege el grupo `/api/v1/admin/*`. Las rutas `/api/v1/me/*` operan siempre
  sobre el usuario de la sesión y nunca aceptan un identificador de usuario (CHK014). Cada ruta
  declara su rol en un único sitio y una prueba recorre la tabla de rutas para confirmar que ninguna
  ruta protegida queda sin middleware (SC-002). La matriz de permisos está en
  [contracts/README.md](./contracts/README.md) (CHK013).
- **Respuesta a "sin rol"** (CHK016): el rol es `NOT NULL` en la base, así que un usuario sin rol no
  puede existir. El caso de FR-003 se interpreta como un usuario cuyo registro de perfil del rol falta
  (p. ej. rol `doctor` sin fila en `medico`); el login responde `ACCOUNT_WITHOUT_ROLE`.
- **Alternativas**: autorización solo en el frontend (prohibida por la constitución IV).

## R9. Acceso a datos: Drizzle + D1, migraciones y atomicidad

- **Decisión**: Drizzle ORM (`drizzle-orm/d1`) para consultas tipadas; `drizzle-kit generate` produce
  migraciones SQL en `/migrations`, que se aplican con `wrangler d1 migrations apply`. Las
  restricciones que Drizzle no expresa (triggers que impiden `UPDATE`/`DELETE` en `evento_seguridad`,
  índices con `COLLATE NOCASE`) se agregan con migraciones SQL escritas a mano. Las operaciones que
  tocan varias tablas usan `db.batch([...])`, que D1 ejecuta de forma atómica (no hay transacciones
  interactivas).
- **Justificación**: tipos generados desde el esquema, migraciones SQL versionadas y revisables, e
  integridad en la base (constitución V).
- **Alternativas**: SQL directo con `env.DB.prepare` (sin tipos de resultado); Prisma (adaptador D1
  más pesado para el límite de 3 MB del plan gratuito).

## R10. Frontend: enrutamiento, datos, estilos y fuentes

- **Decisión**:
  - React 19 + React Router 7 en modo de datos (`createBrowserRouter`), con rutas protegidas por un
    `loader` que consulta la sesión.
  - TanStack Query 5 para las llamadas a la API, con un cliente `fetch` único que interpreta el
    formato de error `{ error: { code, message, fields? } }`.
  - Tailwind CSS 4 (`@tailwindcss/vite`). Los tokens de `diseno-ui.md` se declaran en `@theme` después
    de `--color-*: initial;`, que elimina la paleta por defecto: así solo existen clases de color de
    los tokens (constitución VI).
  - Fuentes Source Serif 4 y Source Sans 3 autoalojadas con `@fontsource-variable/*` (sin peticiones a
    terceros, lo que simplifica la CSP y la privacidad).
  - Íconos `lucide-react`.
  - Formularios controlados con los esquemas Zod compartidos; validación al salir del campo (FR-020).
- **Justificación**: es el stack fijado por los analistas; las decisiones adicionales evitan
  dependencias (no se agrega librería de formularios).
- **Alternativas**: React Hook Form (dependencia adicional sin necesidad para 5 formularios: rechazada
  por la constitución VIII); Google Fonts por CDN (petición a terceros: rechazada).

## R11. Validación compartida y formato de errores

- **Decisión**: los esquemas Zod de `src/shared/schemas/` se usan en el frontend (formularios) y en
  el Worker (`@hono/zod-validator`). Toda respuesta de error sigue
  `{ error: { code: string, message: string, fields?: Record<string, string> } }` con `message` en
  español. Un `onError` global de Hono convierte errores de validación (400), de autorización
  (401/403), de conflicto (409), de bloqueo (423) y no previstos (500, sin detalles internos).
- **Justificación**: constitución VII (una sola definición por contrato) y II (mensajes en español).

## R12. Búsqueda y paginación con 15 000 usuarios

- **Decisión**: columna `search_text` (apellidos y nombres en minúsculas y sin tildes) con índice
  `COLLATE NOCASE`. La búsqueda usa prefijo (`LIKE 'texto%'`) sobre `dni`, el código del rol
  (estudiante o CMP) y `search_text`. La paginación es por `LIMIT/OFFSET` de 10 filas (FR-028); los
  conteos por pestaña se obtienen en la misma consulta agregada (`COUNT(*) ... GROUP BY role`).
- **Justificación**: con índices, 15 000 filas responden en pocos milisegundos de D1 (SC-007). La
  espera de D1 no cuenta como CPU del Worker.
- **Alternativas**: FTS5 (innecesario para búsqueda por prefijo); paginación por cursor (no permite
  "Página X de Y" como el prototipo).

## R13. Edición concurrente

- **Decisión**: control optimista con la columna `version` en `usuario`. `PATCH` y los cambios de
  estado envían la versión leída; si no coincide, la API responde `409 VERSION_CONFLICT` con el
  mensaje "Los datos de este usuario cambiaron. Recárgalos antes de guardar." (casos límite de la
  spec).

## R14. Fechas y zona horaria

- **Decisión**: todas las fechas se guardan como enteros (milisegundos UTC desde la época) y se
  muestran con `Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima' })` mediante una única
  utilidad compartida en `src/shared/datetime.ts`, con pruebas (constitución V).

## R15. Entornos y modo demostración

- **Decisión**: variable `APP_ENV` (`local` | `demo` | `production`) y variable `DEMO_MODE`
  (`true`/`false`). El panel "Accesos de Prueba" y el endpoint `GET /api/v1/demo/accounts` solo se
  habilitan si `DEMO_MODE=true`. Al arrancar, si `APP_ENV=production` y `DEMO_MODE=true`, el Worker
  responde 500 a toda petición de la API y registra el error de configuración: así es imposible
  publicar las credenciales demo en producción (FR-008, FR-036a, SC-010). La instancia pública del
  curso usa `APP_ENV=demo` y `DEMO_MODE=true`. Las contraseñas demo no son secretos: se documentan en
  el `quickstart.md` y el seed solo se aplica en local y en la instancia demo.
- **Justificación**: las clarificaciones de CHK026 fijan que la instancia del curso es de
  demostración.

## R16. Datos semilla

- **Decisión**: `seed/seed.sql`, generado por el script `scripts/generate-seed.ts` (Node, Web Crypto)
  a partir de `seed/seed-data.ts`, porque las contraseñas demo deben llegar ya con hash PBKDF2. El
  seed incluye 5 especialidades, un catálogo reducido de escuelas profesionales, 1 administrador,
  4 médicos y 10 estudiantes, todos ficticios (constitución IV, FR-036). Se versiona el `.sql`
  generado para que `wrangler d1 execute --file` no requiera ejecutar el script.

## R17. Pruebas

- **Decisión**: Vitest con dos proyectos en `vitest.config.ts`:
  - `worker`: `@cloudflare/vitest-pool-workers` lee `wrangler.jsonc`, aplica las migraciones a una D1
    aislada por archivo de prueba (`readD1Migrations` + `applyD1Migrations` en el *setup*) y prueba
    las rutas con `SELF.fetch` o `app.request`.
  - `ui`: entorno `jsdom` con Testing Library (`@testing-library/react`, `user-event`,
    `jest-dom`) para los componentes clave (formulario de login, tabla de usuarios, diálogos).
  - Cada regla de negocio y endpoint tiene pruebas, incluidas las de rol no autorizado (constitución
    VII, SC-002).
- **Nota**: `vitest-pool-workers` exige una versión de Vitest compatible; se instala la que indique su
  documentación al crear el proyecto.

## R18. Calidad

- **Decisión**: ESLint (configuración plana con `typescript-eslint`, `eslint-plugin-react-hooks` y
  `eslint-plugin-jsx-a11y` para cubrir parte de WCAG) y Prettier. `tsconfig` con `strict: true` y
  `noUncheckedIndexedAccess`. Script `npm run check` = `lint` + `typecheck` + `test`.

## R19. Versión visible y notificaciones

- **Decisión**: la versión del pie de la barra lateral se toma de `package.json` y se inyecta en el
  build con `define` de Vite. La campana muestra el estado vacío sin consultar la API, porque las
  notificaciones no existen hasta la feature 004 (FR-014); no se crea un endpoint vacío (YAGNI).

---

## Puntos de la spec que este plan interpreta y conviene confirmar

| Ítem | Interpretación del plan | Dónde |
|---|---|---|
| CHK001 | El contador de intentos no tiene ventana temporal | R5 |
| CHK003 | Se acepta el riesgo de bloqueo intencional; la recuperación lo levanta | R5 |
| CHK004 | Máximo 3 solicitudes de recuperación por cuenta por hora | R5 |
| CHK016 | "Sin rol" = falta el registro de perfil del rol | R8 |

## Fuentes

- [Cloudflare Workers – Limits](https://developers.cloudflare.com/workers/platform/limits/)
- [workerd issue #1346 – límite de iteraciones de PBKDF2](https://github.com/cloudflare/workerd/issues/1346)
- [Changelog 2025-06-17 – `run_worker_first` con patrones](https://developers.cloudflare.com/changelog/2025-06-17-advanced-routing/)
- [Static Assets – Single Page Application](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/)
- [workers-sdk issue #8879 – SPA y rutas `/api` con vite-react-template](https://github.com/cloudflare/workers-sdk/issues/8879)
