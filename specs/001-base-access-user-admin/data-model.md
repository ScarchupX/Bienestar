# Modelo de datos (Fase 1): Base del sistema, acceso y administración de usuarios

**Feature**: `001-base-access-user-admin` · **Fecha**: 2026-12-06 · **Plan**: [plan.md](./plan.md)

Alineado con el modelo de dominio de `docs/contexto/requisitos.md` (sección 9) y con las entidades
clave de la [spec](./spec.md). Base de datos: Cloudflare D1 (SQLite).

## Convenciones

- **Nombres**: las tablas llevan el nombre de la entidad del dominio en español, en `snake_case` y sin
  tildes (`usuario`, `medico`, `enlace_acceso`); las columnas y los valores enumerados están en inglés
  técnico (constitución II). La interfaz traduce los valores a etiquetas en español.
- **Identificadores**: `id TEXT` con UUID v4 (`crypto.randomUUID()`); no son secuenciales, así que no
  permiten enumerar usuarios por URL.
- **Fechas**: `INTEGER` con milisegundos UTC desde la época; se muestran en `America/Lima`
  (constitución V, research R14).
- **Booleanos**: `INTEGER` 0/1 con `CHECK (col IN (0,1))`.
- **Integridad**: claves foráneas activas (D1 las aplica por defecto), `NOT NULL`, `CHECK` y `UNIQUE`
  según cada tabla. Las operaciones de varias tablas se ejecutan en un único `batch`.
- **Borrado**: no hay borrado físico de usuarios ni de sus datos (FR-033); solo cambios de estado.

## Diagrama de relaciones

```mermaid
erDiagram
    usuario ||--o| estudiante : "rol student"
    usuario ||--o| medico : "rol doctor"
    usuario ||--o| administrador : "rol admin"
    especialidad ||--o{ medico : "tiene"
    escuela_profesional ||--o{ estudiante : "agrupa"
    usuario ||--o{ sesion : "abre"
    usuario ||--o{ enlace_acceso : "recibe"
    usuario ||--o{ preferencia_notificacion : "elige"
    usuario ||--o{ evento_seguridad : "afectado"
    usuario ||--o{ correo_simulado : "destinatario"
```

## Entidades

### usuario (Usuario)

Cuenta de acceso de una persona. Corresponde a `Usuario` del modelo de IS-387 (codUsuario,
correoInstitucional, contraseña, estado) más los datos personales comunes.

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| `id` | TEXT | PK | codUsuario |
| `email` | TEXT | NOT NULL, UNIQUE, en minúsculas, `CHECK (email LIKE '%@unsch.edu.pe')` | FR-001, RN10 |
| `role` | TEXT | NOT NULL, `CHECK (role IN ('student','doctor','admin'))` | FR-009 |
| `status` | TEXT | NOT NULL, `CHECK (status IN ('active','suspended','inactive'))`, por defecto `active` | FR-030 |
| `status_reason` | TEXT | NULL; obligatorio (validado en la API) al pasar a `suspended` o `inactive` | FR-030 |
| `status_changed_at` | INTEGER | NULL | FR-030 |
| `first_names` | TEXT | NOT NULL, 1–80 caracteres | nombres |
| `last_names` | TEXT | NOT NULL, 1–80 caracteres | apellidos |
| `dni` | TEXT | NOT NULL, UNIQUE, `CHECK (length(dni) = 8)`, solo dígitos | FR-026 |
| `phone` | TEXT | NULL, 9 dígitos que empiezan por 9 | FR-016 |
| `search_text` | TEXT | NOT NULL; apellidos y nombres en minúsculas sin tildes; índice `COLLATE NOCASE` | FR-028, R12 |
| `password_hash` | TEXT | NULL mientras la activación esté pendiente | FR-027, R2 |
| `password_salt` | TEXT | NULL igual que el hash | R2 |
| `password_iterations` | INTEGER | NULL igual que el hash; 3 000 (constante `PBKDF2_ITERATIONS`) | R2 |
| `password_changed_at` | INTEGER | NULL; fecha de la última activación, restablecimiento o cambio | FR-017 |
| `activated_at` | INTEGER | NULL = "Activación pendiente" | FR-027 |
| `failed_login_count` | INTEGER | NOT NULL, por defecto 0 | FR-004 |
| `locked_until` | INTEGER | NULL | FR-004 |
| `version` | INTEGER | NOT NULL, por defecto 1; se incrementa en cada cambio | R13 |
| `created_at` | INTEGER | NOT NULL | — |
| `created_by` | TEXT | NULL, FK → `usuario.id` (NULL en el seed) | FR-034 |
| `updated_at` | INTEGER | NOT NULL | — |

**Reglas**

- El correo se normaliza (sin espacios, en minúsculas) antes de guardar y de comparar.
- `role` no cambia después de crear el usuario (FR-029); la API no ofrece forma de modificarlo.
- Debe existir exactamente una fila del perfil que corresponde a `role` (estudiante, medico o
  administrador). Si falta, el login responde `ACCOUNT_WITHOUT_ROLE` (FR-003, research R8).
- No se puede pasar a `suspended` o `inactive` al propio administrador que actúa ni al último
  administrador `active` (FR-031).

**Estados de la cuenta** (FR-030):

```mermaid
stateDiagram-v2
    [*] --> active : alta por el administrador (activated_at = NULL)
    active --> suspended : suspender (motivo obligatorio)
    active --> inactive : desactivar (motivo obligatorio)
    suspended --> active : activar
    suspended --> inactive : desactivar (motivo obligatorio)
    inactive --> active : reactivar
```

- Toda transición a `suspended` o `inactive` revoca las sesiones abiertas en el mismo `batch`.
- "Activación pendiente" no es un estado sino `activated_at IS NULL`; puede combinarse con cualquier
  estado. Solo puede ingresar un usuario `active` con `activated_at` no nulo.
- Reactivar una cuenta `inactive` conserva su contraseña (CHK011, interpretación del plan).

**Ingreso permitido** = `status = 'active'` ∧ `activated_at IS NOT NULL` ∧ (`locked_until IS NULL` ∨
`locked_until ≤ ahora`) ∧ existe el perfil del rol.

### estudiante (Estudiante)

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| `usuario_id` | TEXT | PK, FK → `usuario.id` | — |
| `student_code` | TEXT | NOT NULL, UNIQUE, 8 dígitos | codEstudiante, FR-026 |
| `escuela_profesional_id` | TEXT | NOT NULL, FK → `escuela_profesional.id` | escuelaProfesional |

### medico (Médico)

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| `usuario_id` | TEXT | PK, FK → `usuario.id` | — |
| `cmp` | TEXT | NOT NULL, UNIQUE, 4–6 dígitos | codMédico (colegiatura CMP), FR-026 |
| `especialidad_id` | TEXT | NOT NULL, FK → `especialidad.id`; la especialidad debe tener `bookable = 1` | especialidad |

El teléfono del modelo IS-387 se guarda en `usuario.phone`, común a todos los roles.

### administrador (Administrador)

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| `usuario_id` | TEXT | PK, FK → `usuario.id` | codAdmin |
| `position` | TEXT | NOT NULL, 2–80 caracteres (cargo en la DBU) | FR-026 |

### especialidad (Especialidad)

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| `id` | TEXT | PK | idEspecialidad |
| `name` | TEXT | NOT NULL, UNIQUE | nombreEspecialidad |
| `description` | TEXT | NOT NULL | descripción |
| `schedule_info` | TEXT | NOT NULL; días y horario informativos, p. ej. "Lun–Vie 08:00–18:00" | requisitos §8 |
| `bookable` | INTEGER | NOT NULL, 0/1; el Tópico de Urgencias es 0 | requisitos §8 |

La feature 002 añade los horarios de atención estructurados; aquí `schedule_info` es solo texto
informativo.

### escuela_profesional (catálogo)

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | TEXT | PK |
| `name` | TEXT | NOT NULL, UNIQUE |
| `faculty` | TEXT | NOT NULL |

Catálogo de apoyo para el campo "Escuela profesional" del estudiante (columna "Escuela /
Especialidad" de la tabla de usuarios). Se carga con el seed; no tiene pantalla de gestión.

### sesion (Sesion)

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| `id` | TEXT | PK | — |
| `usuario_id` | TEXT | NOT NULL, FK → `usuario.id`, índice | — |
| `token_hash` | TEXT | NOT NULL, UNIQUE (SHA-256 del token de la cookie) | R3 |
| `created_at` | INTEGER | NOT NULL | — |
| `last_activity_at` | INTEGER | NOT NULL | FR-007 |
| `expires_at` | INTEGER | NOT NULL = `last_activity_at` + 8 h | FR-007 |
| `revoked_at` | INTEGER | NULL | FR-006 |
| `revoked_reason` | TEXT | NULL, `CHECK IN ('logout','password_changed','password_reset','account_suspended','account_inactive')` | — |

Una sesión es válida si `revoked_at IS NULL` y `expires_at > ahora`. Se permiten varias sesiones por
usuario (CHK006, interpretación del plan: FR-017 cierra "las demás"). Las sesiones caducadas se
conservan, ya que forman parte del historial de acceso (FR-033).

### enlace_acceso (EnlaceAcceso)

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| `id` | TEXT | PK | — |
| `usuario_id` | TEXT | NOT NULL, FK → `usuario.id`, índice | — |
| `type` | TEXT | NOT NULL, `CHECK (type IN ('activation','reset'))` | FR-022, FR-027 |
| `token_hash` | TEXT | NOT NULL, UNIQUE | R6 |
| `created_at` | INTEGER | NOT NULL | — |
| `expires_at` | INTEGER | NOT NULL; +72 h (activation) o +30 min (reset) | FR-022, FR-027 |
| `used_at` | INTEGER | NULL | FR-022 |
| `superseded_at` | INTEGER | NULL | FR-022, FR-027 |
| `created_by` | TEXT | NULL, FK → `usuario.id` (administrador que lo envió; NULL si lo pidió el usuario) | FR-032 |

**Válido** = `used_at IS NULL` ∧ `superseded_at IS NULL` ∧ `expires_at > ahora`. Al emitir un enlace
nuevo, los válidos del mismo usuario y tipo pasan a `superseded_at = ahora`.

### preferencia_notificacion (PreferenciaNotificacion)

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| `usuario_id` | TEXT | FK → `usuario.id` | — |
| `notification_type` | TEXT | `CHECK IN ('appointment_booked','appointment_cancelled','appointment_rescheduled','appointment_reminder','penalty')` | FR-019 |
| `email_enabled` | INTEGER | NOT NULL, 0/1, por defecto 1 | FR-019 |
| | | PK (`usuario_id`, `notification_type`) | |

Si falta una fila, se asume `email_enabled = 1`. La feature 004 consulta esta tabla antes de enviar un
correo.

### correo_simulado (CorreoSimulado)

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| `id` | TEXT | PK | — |
| `to_email` | TEXT | NOT NULL | FR-023 |
| `usuario_id` | TEXT | NULL, FK → `usuario.id` | — |
| `subject` | TEXT | NOT NULL | — |
| `body_text` | TEXT | NOT NULL; puede contener el enlace con el token en claro (riesgo aceptado, FR-027) | FR-023 |
| `contains_link` | INTEGER | NOT NULL, 0/1 | FR-023 |
| `created_at` | INTEGER | NOT NULL, índice descendente | — |

Nunca contiene contraseñas (FR-035). Su conservación queda pendiente de definir (CHK020).

### evento_seguridad (EventoSeguridad)

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| `id` | TEXT | PK | — |
| `type` | TEXT | NOT NULL, ver catálogo | FR-034 |
| `occurred_at` | INTEGER | NOT NULL | FR-034 |
| `target_usuario_id` | TEXT | NULL, FK → `usuario.id`; índice (`target_usuario_id`, `occurred_at` DESC) | FR-034a |
| `actor_usuario_id` | TEXT | NULL, FK → `usuario.id` (NULL = el propio usuario sin sesión o el sistema) | FR-034 |
| `detail` | TEXT | NULL; JSON sin datos sensibles: nunca contraseñas, tokens ni correos de terceros | FR-034, FR-035 |

**Solo lectura**: dos triggers (`BEFORE UPDATE` y `BEFORE DELETE` con `RAISE(ABORT, ...)`) impiden
modificar o borrar eventos (FR-034a).

**Catálogo de tipos**: `LOGIN_SUCCEEDED`, `LOGIN_FAILED`, `ACCOUNT_LOCKED`, `LOGOUT`,
`PASSWORD_CHANGED`, `PASSWORD_RESET_REQUESTED`, `PASSWORD_SET_VIA_LINK`, `ACTIVATION_LINK_SENT`,
`RESET_LINK_SENT_BY_ADMIN`, `USER_CREATED`, `USER_UPDATED`, `USER_STATUS_CHANGED`,
`OUTBOX_MESSAGE_OPENED`, `PROFILE_UPDATED`.

Un fallo de ingreso con un correo no registrado se registra como `LOGIN_FAILED` sin
`target_usuario_id` y con `detail = {"reason":"unknown_account"}`, sin guardar el correo (CHK022).

## Validaciones compartidas (esquemas Zod en `src/shared/schemas`)

| Campo | Regla | Mensaje (es-PE) |
|---|---|---|
| Correo | se recortan los espacios y se pasa a minúsculas; formato de correo que termina en `@unsch.edu.pe` | "Ingresa un correo institucional @unsch.edu.pe." |
| Contraseña nueva | 8–128 caracteres, al menos una letra y un número, distinta de la actual | "La contraseña debe tener al menos 8 caracteres, con letras y números." |
| Confirmación | igual a la contraseña nueva | "Las contraseñas no coinciden." |
| DNI | exactamente 8 dígitos | "El DNI debe tener 8 dígitos." |
| Teléfono | `^9\d{8}$` | "Ingresa un celular de 9 dígitos que empiece por 9." |
| Código de estudiante | exactamente 8 dígitos | "El código de estudiante debe tener 8 dígitos." |
| CMP | 4–6 dígitos | "El número de colegiatura CMP debe tener entre 4 y 6 dígitos." |
| Motivo de suspensión o baja | 5–300 caracteres | "Indica el motivo (mínimo 5 caracteres)." |

## Relación con el modelo de IS-387

| Modelo IS-387 | Esta feature | Comentario |
|---|---|---|
| Usuario (codUsuario, correoInstitucional, contraseña, estado) | `usuario` | Se añaden datos de seguridad (bloqueo, versión, activación). |
| Estudiante (codEstudiante, nombres, apellidos, escuelaProfesional) | `usuario` + `estudiante` | Nombres y apellidos pasan a `usuario` (comunes a todos los roles). |
| Médico (codMédico, nombres, apellidos, especialidad, teléfono) | `usuario` + `medico` | codMédico = número CMP; teléfono en `usuario.phone`. |
| Administrador (codAdmin, nombres, apellidos) | `usuario` + `administrador` | Se añade el cargo (FR-026). |
| Especialidad (idEspecialidad, nombreEspecialidad, descripción) | `especialidad` | Se añaden el horario informativo y si admite reserva. |
| Notificación (asunto, mensaje, fechaEnvío, canal, estado) | `correo_simulado` (parcial) | La feature 004 completa las notificaciones. |
| — | `sesion`, `enlace_acceso`, `preferencia_notificacion`, `evento_seguridad`, `escuela_profesional` | Nuevas, exigidas por la spec y la constitución IV. |
