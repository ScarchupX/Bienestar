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
