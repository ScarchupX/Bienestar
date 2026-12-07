# Contratos de la API (feature 001)

Base de las rutas: `/api/v1`. Formato: OpenAPI 3.1. Todas las respuestas son JSON, salvo las `204`.

| Archivo | Contenido | CU / RF |
|---|---|---|
| [common.openapi.yaml](./common.openapi.yaml) | Componentes compartidos: error, usuario de sesión, paginación | — |
| [auth.openapi.yaml](./auth.openapi.yaml) | Salud, sesión, login, logout, recuperación, fijar contraseña, cuentas demo | CU-01, CU-02 (RF02, RF05, RF06) |
| [profile.openapi.yaml](./profile.openapi.yaml) | Perfil propio, cambio de contraseña, preferencias de notificación | CU-02 (RF04) |
| [users.openapi.yaml](./users.openapi.yaml) | Administración de usuarios, catálogos, bandeja simulada, eventos de seguridad | CU-03 (RF01, RF03) |

## Sesión, CSRF y errores

- La sesión viaja en la cookie `__Host-bienestar_session` (HttpOnly, Secure, SameSite=Lax), que la API
  emite al iniciar sesión. Ningún endpoint devuelve el token en el cuerpo de la respuesta.
- Las peticiones `POST`, `PUT`, `PATCH` y `DELETE` deben llevar un encabezado `Origin` igual al de la
  aplicación; si no, la API responde `403 CSRF_REJECTED`.
- Formato único de error: `{ "error": { "code": "...", "message": "...", "fields": { "campo": "..." } } }`.
  `message` siempre está en español; `fields` solo aparece en los errores de validación o de
  duplicados.

| Código | HTTP | Mensaje (ejemplo) |
|---|---|---|
| `VALIDATION_ERROR` | 400 | "Revisa los campos marcados." |
| `CURRENT_PASSWORD_INCORRECT` | 400 | "La contraseña actual no es correcta." |
| `UNAUTHENTICATED` | 401 | "Tu sesión terminó. Inicia sesión nuevamente." |
| `INVALID_CREDENTIALS` | 401 | "Correo electrónico o contraseña incorrectos" |
| `FORBIDDEN` | 403 | "No tienes permiso para realizar esta acción." |
| `CSRF_REJECTED` | 403 | "La solicitud no se pudo verificar. Recarga la página." |
| `ACCOUNT_SUSPENDED` | 403 | "Tu cuenta está suspendida. Comunícate con la Dirección de Bienestar Universitario." |
| `ACCOUNT_INACTIVE` | 403 | "Tu cuenta está inactiva. Comunícate con la Dirección de Bienestar Universitario." |
| `ACCOUNT_WITHOUT_ROLE` | 403 | "Tu cuenta no tiene un rol asignado. Comunícate con la Dirección de Bienestar Universitario." |
| `NOT_FOUND` | 404 | "No se encontró el recurso solicitado." |
| `DUPLICATE_VALUE` | 409 | "Ya existe un usuario con ese dato." (con `fields`) |
| `VERSION_CONFLICT` | 409 | "Los datos de este usuario cambiaron. Recárgalos antes de guardar." |
| `SELF_STATUS_CHANGE_FORBIDDEN` | 409 | "No puedes suspender ni desactivar tu propia cuenta." |
| `LAST_ACTIVE_ADMIN` | 409 | "Debe quedar al menos un administrador activo." |
| `ALREADY_ACTIVATED` | 409 | "Esta cuenta ya está activada." |
| `LINK_INVALID` | 410 | "El enlace no es válido o ya caducó. Solicita uno nuevo." |
| `ACCOUNT_LOCKED` | 423 | "Cuenta bloqueada temporalmente por intentos fallidos. Intenta nuevamente en N minutos." |
| `INTERNAL_ERROR` | 500 | "Ocurrió un error inesperado. Intenta nuevamente." |

## Matriz de permisos (CHK013)

`—` = sin sesión · `E` = estudiante · `M` = médico · `A` = administrador. Cualquier combinación no
listada recibe `401 UNAUTHENTICATED` (sin sesión) o `403 FORBIDDEN` (rol no autorizado).

| Operación | Método y ruta | — | E | M | A |
|---|---|:-:|:-:|:-:|:-:|
| Salud del servicio | `GET /health` | ✓ | ✓ | ✓ | ✓ |
| Cuentas demo (solo con `DEMO_MODE=true`) | `GET /demo/accounts` | ✓ | ✓ | ✓ | ✓ |
| Iniciar sesión | `POST /auth/login` | ✓ | ✓ | ✓ | ✓ |
| Solicitar recuperación | `POST /auth/password-reset` | ✓ | ✓ | ✓ | ✓ |
| Verificar enlace | `POST /auth/links/verify` | ✓ | ✓ | ✓ | ✓ |
| Fijar contraseña con enlace | `POST /auth/set-password` | ✓ | ✓ | ✓ | ✓ |
| Sesión actual | `GET /auth/session` | | ✓ | ✓ | ✓ |
| Cerrar sesión | `POST /auth/logout` | | ✓ | ✓ | ✓ |
| Ver / editar perfil propio | `GET, PATCH /me/profile` | | ✓ | ✓ | ✓ |
| Cambiar contraseña propia | `POST /me/password` | | ✓ | ✓ | ✓ |
| Preferencias de notificación | `GET, PUT /me/notification-preferences` | | ✓ | ✓ | ✓ |
| Catálogos (especialidades, escuelas) | `GET /admin/catalogs` | | | | ✓ |
| Listar / buscar usuarios | `GET /admin/users` | | | | ✓ |
| Crear usuario | `POST /admin/users` | | | | ✓ |
| Ver / editar usuario | `GET, PATCH /admin/users/{id}` | | | | ✓ |
| Cambiar estado | `POST /admin/users/{id}/status` | | | | ✓ |
| Reenviar activación | `POST /admin/users/{id}/activation-link` | | | | ✓ |
| Enviar enlace de restablecimiento | `POST /admin/users/{id}/reset-link` | | | | ✓ |
| Eventos de seguridad de un usuario | `GET /admin/users/{id}/security-events` | | | | ✓ |
| Bandeja simulada (lista / mensaje) | `GET /admin/outbox`, `GET /admin/outbox/{id}` | | | | ✓ |

Las rutas `/me/*` siempre operan sobre el usuario de la sesión y no aceptan identificadores de otro
usuario (CHK014).
