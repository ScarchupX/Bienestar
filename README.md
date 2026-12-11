# Bienestar UNSCH — Gestión de citas de Bienestar Universitario

[![Deploy](https://github.com/ScarchupX/Bienestar/actions/workflows/deploy.yml/badge.svg)](https://github.com/ScarchupX/Bienestar/actions/workflows/deploy.yml)

**Sitio publicado:** https://bienestar-unsch.cafe-luna-lima.workers.dev (instancia de demostración:
cualquiera puede entrar con los "Accesos de Prueba"; no escribas datos reales).

Aplicación web (SPA React + API Hono) en un único Cloudflare Worker con base de datos D1.
Todos los datos incluidos son ficticios.

## Puesta en marcha

```bash
npm install
npm run db:reset:local   # borra la base local, migra y carga los datos de demostración
npm run dev
npm run check            # lint, tipos y pruebas
```

Las cuentas de demostración aparecen en "Accesos de Prueba" de la pantalla de inicio de sesión
(solo en modo demostración). El estudiante `estudiante10.demo@unsch.edu.pe` tiene una penalidad
activa, `estudiante6` una cumplida, `estudiante7` una revocada y `estudiante5` una falta por confirmar.

## Datos de demostración de horarios y citas

`seed/seed-schedule.sql` se genera con fechas relativas al día en que se ejecuta
(`npm run seed:schedule`, incluido en `db:seed:local`) y no se versiona: programaciones, bloques de
4 semanas, citas en varios estados, un cierre, faltas, penalidades y avisos. Si las fechas quedan viejas, basta
con `npm run db:reset:local`.

## Atención médica, historial y recetas

| Pantalla | Ruta | Quién |
|---|---|---|
| Agenda, llegadas, inasistencias y pacientes en espera | `/agenda` | Médico |
| Registro de atención (guarda borrador solo) | `/agenda/atencion/:cita` | Médico |
| Consulta registrada: adendas, receta complementaria, anulación | `/agenda/consultas/:consulta` | Médico |
| Búsqueda de pacientes, historial y antecedentes | `/historial` | Médico |
| Expediente propio y recetas | `/historial`, `/recetas` | Estudiante |
| Receta y constancia de descanso en A4 | `/imprimir/receta/:id`, `/imprimir/descanso/:id` | Médico y estudiante |

`npm run db:reset:local` crea además citas de hoy para cada médico (ejecútalo el día de la prueba) e
historiales ficticios: `estudiante1.demo` tiene tres atenciones, con una receta y un descanso médico.

**Probar el flujo completo**

1. Entra como `medico.general.demo@unsch.edu.pe` y abre "Agenda de Citas".
2. "Marcar llegada" en una cita de hoy y luego "Atender".
3. Completa síntomas, diagnóstico CIE-10, indicaciones, un medicamento y observaciones; marca
   "Descanso médico" y pulsa "Guardar Consulta".
4. Sal y entra como ese estudiante (el código `2026000N` es `estudianteN.demo@unsch.edu.pe`).
5. Abre "Historial Clínico" y "Recetas Médicas": están la atención, la receta y la constancia.
6. Como otro estudiante, abre la dirección de esa receta (`/imprimir/receta/…`): acceso denegado.

El catálogo de medicamentos de producción empieza vacío: se carga desde "Farmacia e Inventario".

## Integración y despliegue continuos

- Cada Pull Request ejecuta `npm ci`, `npm run check` y `npm run build` (`.github/workflows/ci.yml`).
- Cada unión en `main` repite esas comprobaciones, aplica las migraciones de D1, publica el Worker y
  prueba el sitio (`.github/workflows/deploy.yml`).

**Secretos del repositorio** (GitHub → Settings → Secrets and variables → Actions):

- `CLOUDFLARE_ACCOUNT_ID`: lo muestra `npx wrangler whoami`.
- `CLOUDFLARE_API_TOKEN`: en Cloudflare → My Profile → API Tokens → Create Token, plantilla "Edit
  Cloudflare Workers", y añadir el permiso **Account → D1 → Edit**. Guárdalo con
  `gh secret set CLOUDFLARE_API_TOKEN`, que lo pide sin mostrarlo. Nunca va en el repositorio.

**Comprobar el sitio publicado** (PowerShell):
`$env:SMOKE_URL="https://bienestar-unsch.cafe-luna-lima.workers.dev"; npm run smoke`

**Datos de demostración del sitio:** se cargaron el 10/12/2026 y sus fechas no avanzan solas (los
horarios nuevos sí se publican cada noche).

## Gestión de la DBU

El "Panel Administrativo" (`/admin`) es el inicio del administrador y muestra los indicadores del día.
Cada función tiene su página en el menú:

| Opción del menú | Ruta |
|---|---|
| Usuarios | `/admin/usuarios` |
| Horarios de Atención | `/admin/horarios` |
| Correo Simulado | `/admin/correo` |
| Penalidades (e inasistencias) | `/admin/penalidades` |
| Farmacia (lotes, alertas, kardex y entrega de recetas) | `/admin/farmacia` |
| Reportes (CSV y versión imprimible) | `/admin/reportes` |

Los avisos de cada usuario están en la campana.

## Asistente virtual

Botón "Asistente" para el estudiante: responde dudas sobre citas, horarios y reglamento. No tiene acceso
a datos de ningún usuario, no guarda las conversaciones, rechaza preguntas con correos, DNI, códigos o
teléfonos y admite 20 preguntas por estudiante al día.

- **En desarrollo y pruebas responde en modo simulado** ("Modo simulado: …") y no necesita cuenta de
  Cloudflare.
- **En el sitio publicado usa Workers AI** (`ASSISTANT_ENABLED="true"` en `wrangler.jsonc`), dentro del
  cupo diario gratuito. Si se agota o el servicio falla, avisa que no está disponible y el resto del
  sistema sigue funcionando.
- **Para probar el real en tu equipo** (con `npx wrangler login`; gasta cupo), en PowerShell:
  `$env:ASSISTANT_REMOTE="true"; npm run dev`. Al terminar: `Remove-Item Env:ASSISTANT_REMOTE`.

Lo que el asistente sabe está en `src/worker/assistant/knowledge.ts`. Si lo cambias, repite las preguntas
de `specs/005-ui-adjustments/assistant-test-questions.md`.

## Tareas programadas (Cron Triggers)

Definidas en `wrangler.jsonc` y repartidas en `src/worker/scheduled.ts`; ambas se pueden repetir.

| Cron (UTC) | Qué hace |
|---|---|
| `*/15 * * * *` | Marca inasistencias sin registrar, crea recordatorios y envía la cola de correo |
| `0 5 * * *` (00:00 en Lima) | Cumple penalidades, publica 4 semanas de bloques y borra borradores vencidos |

Para dispararlas en local, con `npm run dev` en marcha (usa el puerto que muestre Vite):

```bash
curl "http://localhost:5173/cdn-cgi/handler/scheduled?cron=*/15+*+*+*+*"
curl "http://localhost:5173/cdn-cgi/handler/scheduled?cron=0+5+*+*+*"
```

Cada una responde `ok`. Sin el parámetro `cron` se ejecuta la de 15 minutos. El recordatorio se crea
para citas que empiezan entre 23 y 24 horas después y se reservaron con más de un día de anticipación.

## Correo

Por defecto **no se envía nada**: los correos quedan en la "Bandeja de correo simulada" del panel. El
envío real usa Cloudflare Email Service, exige plan Workers Paid y un dominio verificado; para
activarlo, descomentar `send_email` en `wrangler.jsonc` y definir `EMAIL_ENABLED="true"` y
`EMAIL_FROM` en `vars`. El envío real no se ha probado contra el servicio.

## Documentación

Especificaciones y planes en `specs/`; requisitos y prototipos en `docs/contexto/`.
