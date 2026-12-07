# Plan de implementación: Horarios de atención y gestión de citas médicas

**Rama**: `002-schedules-appointments` | **Fecha**: 2026-12-07 | **Spec**: [spec.md](./spec.md)

**Entrada**: especificación de la feature e indicaciones técnicas de los analistas en
`/speckit.plan`.

## Resumen

La DBU define plantillas semanales por médico, de las que salen bloques de 30 minutos; el estudiante
consulta la disponibilidad, reserva, cancela y reprograma, y ve su historial y su inicio (CU-04 a
CU-08 y CU-15; RF07–RF10, RF12, RF21).

Enfoque: se amplía el Worker único de la feature 001. La base de datos impide la doble reserva con
índices únicos parciales y triggers; cada operación es un `batch`. Un Cron Trigger diario mantiene
publicadas 4 semanas. Las decisiones están en [research.md](./research.md).

## Contexto técnico (Technical Context)

**Lenguaje, dependencias, pruebas**: los de la feature 001 (TypeScript `strict`, Hono, Zod, Drizzle,
React 19, React Router, TanStack Query, Tailwind, Vitest). **Sin dependencias nuevas.**

**Almacenamiento**: D1, con migraciones nuevas en `/migrations` (ver [data-model.md](./data-model.md)).

**Plataforma**: Cloudflare Workers, plan gratuito: 10 ms de CPU por petición y por cron, 50 consultas
D1 por invocación (un `batch` cuenta como una), 100 parámetros por sentencia.

**Tipo de proyecto**: aplicación web, SPA y API en un único Worker.

**Rendimiento**: semana de disponibilidad y lista de citas en menos de 2,5 s en 4G (SC-010); p95 de la
API < 500 ms (RNF02); 50 reservas simultáneas del mismo bloque dejan una sola (SC-003).

**Escala supuesta**: hasta 20 médicos (unos 10 000 bloques publicados) y las ~15 000 cuentas de la
feature 001. La demo tiene 4 médicos.

**Restricciones**: sin transacciones interactivas en D1; reglas en el servidor; hora de Lima.

## Verificación de la constitución (Constitution Check)

| Principio | Cómo lo cumple este plan | Estado |
|---|---|---|
| I. Spec-Driven | Los dos cambios pedidos al planificar (reprogramación requerida y ventana de 4 semanas) se llevaron primero a la spec; contratos y datos citan FR/RN. | ✅ |
| II. Idioma | Interfaz y errores en español; código y columnas en inglés; tablas con el término del dominio; valores de estado en inglés. | ✅ |
| III. Cloudflare | Mismo Worker y D1; el proceso programado usa un Cron Trigger; sin servicios externos. | ✅ |
| IV. Seguridad y privacidad | `requireSession` + `requireRole` en cada ruta; citas validadas por dueño (404 si es ajena); el admin no ve el motivo de consulta; demo ficticia. | ✅ |
| V. Integridad | Índice único parcial por bloque (RN08), FK, `CHECK`, triggers; `batch` atómico; 409 en español. Instantes en UTC; reglas recurrentes en hora civil de Lima (constitución 1.0.1). | ✅ |
| VI. Fidelidad y accesibilidad | Pantallas según `01`, `02`, `03`; solo tokens; leyenda con texto e ícono; teclado; tarea de verificación visual. CU-15 no tiene prototipo y sigue el panel administrativo. | ✅ |
| VII. Calidad | Esquemas Zod compartidos; pruebas por regla y endpoint, concurrencia y matriz de permisos. | ✅ |
| VIII. Simplicidad | Cero dependencias nuevas; impresión del navegador para el ticket; sin Durable Objects ni colas. | ✅ |
| IX. Flujo Git | Rama `002-schedules-appointments`, PR a `main`, Conventional Commits. | ✅ |

**Fechas (principio V, constitución 1.0.1)**: todo instante se guarda en UTC; los días de la semana y
el minuto del día de plantillas y especialidades son reglas recurrentes en hora civil de Lima
(research R8). La enmienda requiere la aprobación de los analistas antes de implementar.

**Puerta antes de la Fase 0**: PASA. **Reevaluación tras la Fase 1**: PASA.

## Estructura del proyecto (Project Structure)

### Documentación

```text
specs/002-schedules-appointments/
├── spec.md · plan.md · research.md · data-model.md · quickstart.md
├── contracts/       # README, schedules, availability, appointments
├── checklists/
└── tasks.md         # /speckit.tasks
```

### Código (se añade o modifica)

```text
wrangler.jsonc                      # triggers.crons ["10 5 * * *"]
migrations/                         # tablas, índices parciales, triggers, consultorios
seed/seed-data.ts                   # horas de especialidad, plantillas y citas demo
scripts/generate-schedule-seed.ts   # nuevo → seed/seed-schedule.sql (ignorado por git)

src/shared/
├── datetime.ts                     # + conversión America/Lima (única utilidad)
├── slots.ts                        # nuevo: generación pura de bloques
├── appointments.ts                 # nuevo: estados, etiquetas, reglas de 24 h, texto del reglamento
├── errors.ts · roles.ts            # códigos nuevos; menú "Mis Citas" y "Horarios" disponibles
└── schemas/                        # + schedules.ts, appointments.ts

src/worker/
├── index.ts                        # app + scheduled
├── scheduled.ts                    # nuevo: extensión diaria de la ventana
├── db/schema.ts
├── services/                       # + schedules, closures, availability, appointments,
│                                   #   affected (guarda y reprogramación requerida), penalties
│                                   #   users.ts: estado y especialidad de médico con confirmación
└── routes/                         # + admin-schedules, availability, me-appointments

src/react-app/
├── api/                            # + schedules, appointments
├── pages/                          # BookingPage (3 pasos), AppointmentsPage, AppointmentDetailPage,
│                                   # TicketPage, StudentHome; admin/SchedulesSection
└── components/                     # + SlotGrid, WeekCalendar, Stepper, KpiCard, AppointmentCard

tests/worker/                       # datetime, slots, schedules, closures, availability, booking,
                                    # concurrency, cancel, reschedule, affected, dashboard,
                                    # scheduled, authorization-matrix, db-constraints
tests/ui/                           # BookingPage, AppointmentsPage, CancelDialog, SchedulesSection
```

**Decisión de estructura**: la de la feature 001, sin paquetes ni Workers nuevos.

## Cambios sobre la feature 001

- `services/users.ts` y sus contratos: confirmar citas afectadas al suspender, desactivar o cambiar la
  especialidad de un médico (research R6). Las pruebas existentes de usuarios deben seguir pasando.
- `index.ts` añade el manejador `scheduled` a la app que exporta
  (`Object.assign(app, { scheduled })`), así las pruebas que usan `app.request` no cambian.
- `especialidad` gana columnas de días y horas; `generate-seed.ts` y el seed cambian.
- La página de inicio del estudiante y el menú.

## Seguimiento de complejidad (Complexity Tracking)

Sin violaciones de la constitución.

| Riesgo | Seguimiento |
|---|---|
| El cron supera 10 ms de CPU al recuperar muchos días | Avance por lotes e idempotencia; revisión en la demo. |
| Cuota diaria de escrituras de D1 sin verificar | Medir en la demo (quickstart). |
| La guarda y los triggers son SQL manual que Drizzle no genera | Pruebas en `db-constraints` y revisión de la migración. |

## Puntos abiertos para los analistas

- Aprobar la enmienda 1.0.1 de la constitución en un PR aparte.
- Un estudiante con penalidad no puede reprogramar tampoco una cita que la DBU dejó en
  "Reprogramación requerida" (FR-012a): solo cancelarla.
- Reprogramaciones sin límite (abierto desde `/speckit.clarify`).
