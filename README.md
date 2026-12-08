# Bienestar UNSCH — Gestión de citas de Bienestar Universitario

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
activa.

## Datos de demostración de horarios y citas

`seed/seed-schedule.sql` se genera con fechas relativas al día en que se ejecuta
(`npm run seed:schedule`, incluido en `db:seed:local`) y no se versiona: programaciones, bloques de
4 semanas, citas en varios estados, un cierre y una penalidad. Si las fechas quedan viejas, basta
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

El catálogo de medicamentos de producción queda vacío hasta la feature 004 (farmacia).

## Integración continua

Cada Pull Request ejecuta `npm ci` y `npm run check` (`.github/workflows/ci.yml`). No hay despliegue
automático.

## Proceso programado (Cron Trigger)

Un cron diario (`10 5 * * *`, 00:10 en Lima; ver `wrangler.jsonc`) mantiene publicadas 4 semanas de
bloques. Es idempotente y recupera los días pendientes si una ejecución falló. Para probarlo en
local, con `npm run dev` en marcha:

```bash
curl "http://localhost:5173/cdn-cgi/handler/scheduled"
```

Usa el puerto que muestre Vite.

## Documentación

Especificaciones y planes en `specs/`; requisitos y prototipos en `docs/contexto/`.
