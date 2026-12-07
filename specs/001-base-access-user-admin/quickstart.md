# Guía rápida (Quickstart): Base del sistema, acceso y administración de usuarios

**Feature**: `001-base-access-user-admin` · **Plan**: [plan.md](./plan.md)

Guía para correr la feature en local y comprobar de punta a punta que cumple la
[spec](./spec.md). Los endpoints están en [contracts/](./contracts/README.md) y las tablas en
[data-model.md](./data-model.md).

## Requisitos previos

- Node.js 20 LTS o superior y npm.
- Git.
- Cuenta gratuita de Cloudflare: solo hace falta para desplegar, no para trabajar en local.

## Preparación (una vez)

```bash
npm install
cp .dev.vars.example .dev.vars        # APP_ENV=local, DEMO_MODE=true; .dev.vars está en .gitignore
npm run db:migrate:local              # wrangler d1 migrations apply DB --local
npm run db:seed:local                 # wrangler d1 execute DB --local --file=seed/seed.sql
```

Si se cambian los datos demo de `seed/seed-data.ts`, se regenera el SQL con `npm run seed:generate`.

## Comandos de trabajo

| Comando | Qué hace |
|---|---|
| `npm run dev` | Vite + Worker en local (`http://localhost:5173`); la API responde en `/api/v1/*`. |
| `npm run check` | Lint + typecheck + pruebas: debe terminar sin errores antes de cada commit y PR (constitución VII). |
| `npm run test` | Solo las pruebas (proyectos `worker` y `ui`). |
| `npm run build` | Build de producción (assets + Worker). |
| `npm run db:reset:local` | Borra la D1 local y vuelve a aplicar migraciones y seed. |

## Cuentas de demostración (ficticias)

Disponibles solo en local y en la instancia demo (`DEMO_MODE=true`). También aparecen en el panel
"Accesos de Prueba" del login.

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | `admin.demo@unsch.edu.pe` | `Demo2026admin` |
| Médico | `medico.general.demo@unsch.edu.pe` | `Demo2026medico` |
| Estudiante | `estudiante1.demo@unsch.edu.pe` | `Demo2026estudiante` |

Las cuentas restantes del seed (3 médicos y 9 estudiantes más) usan el mismo patrón y figuran en
`seed/seed-data.ts`. Son contraseñas públicas de demostración y nunca deben existir en producción
(FR-036a).

## Escenarios de validación

Comprobar cada uno en `http://localhost:5173` después de `npm run dev`.

### 1. Acceso por rol (Historia 1, P1)

1. Iniciar sesión con cada cuenta demo → cada una llega a su página de inicio y el menú lateral
   muestra solo las opciones de su rol; las de módulos futuros aparecen como "Próximamente".
2. Ingresar una contraseña incorrecta → "Correo electrónico o contraseña incorrectos"; el campo de
   contraseña queda vacío y el correo se conserva.
3. Fallar 5 veces seguidas con la cuenta del estudiante → aviso de bloqueo con el tiempo restante; ni
   la contraseña correcta permite ingresar durante 15 minutos.
4. Con la sesión del estudiante, abrir `/admin` → acceso denegado; `GET /api/v1/admin/users` → 403.
5. Pulsar "Cerrar sesión" y luego "Atrás" en el navegador → se vuelve al login; la sesión anterior ya
   no sirve (`GET /api/v1/auth/session` → 401).

### 2. Administración de usuarios (Historia 2, P2)

1. Como administrador: "Panel Administrativo" → sección "Gestión de Usuarios, Roles y Permisos" →
   "+ Nuevo Usuario" → crear un estudiante → aparece con la marca "Activación pendiente".
2. Sección "Bandeja de correo simulada" → abrir el correo de activación → abrir el enlace en otra
   ventana privada, fijar la contraseña e iniciar sesión con el estudiante nuevo.
3. Buscar al estudiante por su código, por su DNI y por su apellido; buscar `zzzz` → "Usuario no
   encontrado".
4. Suspenderlo con un motivo → su sesión abierta termina en la siguiente acción y no puede volver a
   ingresar; activarlo → vuelve a ingresar.
5. Intentar suspender la propia cuenta del administrador → el sistema lo impide y explica el motivo.
6. Abrir el ícono "historial" del estudiante → se ven el alta, el envío de la activación, la apertura
   del correo en la bandeja simulada, la fijación de la contraseña y los cambios de estado.

### 3. Recuperación de contraseña (Historia 3, P2)

1. En el login, "¿Olvidó su contraseña institucional?" → ingresar el correo del médico demo → mensaje
   neutro. Repetir con un correo inexistente → el mismo mensaje.
2. En la bandeja simulada (como administrador), abrir el enlace, fijar una contraseña nueva → ingresar
   con ella. Abrir de nuevo el mismo enlace → "El enlace no es válido o ya caducó".

### 4. Perfil propio (Historia 4, P3)

1. "Mi Perfil" → cambiar el teléfono a `912345678`; probar `12345` → error de formato al salir del
   campo.
2. Pestaña Seguridad → cambiar la contraseña; una sesión abierta en otro navegador queda cerrada.
3. Pestaña Notificaciones → desactivar "Recordatorio de cita", guardar, cerrar sesión, volver a entrar
   → la preferencia se conserva.

### 5. Comprobaciones transversales

- Ancho de 375 px (herramientas de desarrollo del navegador): la barra lateral se colapsa y ninguna
  pantalla tiene desplazamiento horizontal (SC-008).
- Completar el login, el cambio de contraseña y la creación de un usuario solo con el teclado, con el
  foco visible (SC-009).
- Comparar el login con `docs/contexto/ui/07-login.png` y la sección de usuarios con
  `docs/contexto/ui/05-panel-admin-farmacia.png` (constitución VI).

## Comprobación previa al despliegue (riesgo de CPU, research R2)

El límite de 10 ms de CPU del plan gratuito no se aplica en local. Antes de dar por cerrada la
feature, desplegar en la instancia demo e iniciar sesión 20 veces seguidas: ninguna petición debe
fallar con el error 1102. Si falla, bajar las iteraciones como indica [research.md](./research.md#r2-hash-de-contraseñas-en-el-plan-gratuito-️-riesgo).
