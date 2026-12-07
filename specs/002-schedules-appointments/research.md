# Fase 0 — Decisiones técnicas (feature 002)

El stack y la arquitectura son los de la feature 001 (`../001-base-access-user-admin/plan.md`). Aquí
solo se registra lo nuevo. No quedan puntos `NEEDS CLARIFICATION`.

## Límites del plan gratuito que condicionan el diseño

Consultados el 2026-12-07 en la documentación de Cloudflare (límites de D1 y de Workers):

| Límite (Free) | Valor |
|---|---|
| Consultas D1 por invocación | 50; un `batch()` cuenta como **una** |
| Parámetros enlazados por sentencia | 100 |
| Longitud de una sentencia SQL | 100 KB |
| Tamaño de un valor de texto | 2 MB |
| CPU por petición y por Cron Trigger | 10 ms |
| Cron Triggers por cuenta | 5 |

La cuota diaria de filas escritas no figura en esas páginas: **sin verificar** (se revisa en la
instancia demo).

## R1. Plantilla, bloques y ventana de 4 semanas

- **Decisión**: `horario_atencion` guarda la plantilla semanal; `bloque_horario` las instancias de
  30 minutos. Al guardar se generan los bloques de hoy a hoy + 27 días dentro de la vigencia. La
  función de generación es pura y vive en `src/shared/slots.ts`.
- **Motivo**: los bloques materializados permiten claves foráneas, cierres puntuales e índices únicos.
- **Alternativas**: calcular la disponibilidad al vuelo desde la plantilla (no admite restricción
  única sobre el bloque, que exige el principio V).

## R2. Inserción de bloques en una sola sentencia

- **Decisión**: `INSERT INTO bloque_horario … SELECT … FROM json_each(?1) WHERE true ON CONFLICT DO
  NOTHING`, con un único parámetro JSON.
- **Motivo**: una programación produce cientos de filas y el límite es de 100 parámetros por
  sentencia. `ON CONFLICT DO NOTHING` hace la operación repetible sin ocultar otros errores.
- **Alternativas**: una sentencia por bloque (innecesariamente costoso en CPU); `INSERT OR IGNORE`
  (silencia también fallos de `NOT NULL` y `CHECK`).

## R3. Extensión diaria con Cron Trigger

- **Decisión**: un cron `10 5 * * *` (00:10 en Lima). Cada plantilla activa guarda
  `generated_until_at`; el proceso genera solo desde ahí hasta el final de la ventana y aplica los
  cierres vigentes.
- **Motivo**: normalmente es un día por plantilla, lo que cabe en 10 ms de CPU; si una ejecución
  falla, la siguiente recupera los días pendientes.
- **Riesgo**: tras muchos días sin ejecutarse, o con muchos médicos, la recuperación puede superar la
  CPU. El proceso confirma por lotes de plantillas para avanzar en ejecuciones sucesivas.
- **Configuración**: `triggers.crons` en el nivel superior de `wrangler.jsonc`; es una clave
  heredable por el entorno `production`.

## R4. Doble reserva y concurrencia (RN08, RN07)

- **Decisión**: la base impide los conflictos; la reserva es un único `batch`.

  | Regla | Mecanismo | Error de la API |
  |---|---|---|
  | Una cita activa por bloque | índice único parcial `cita(bloque_id)` | 409 `SLOT_TAKEN` |
  | Sin cruces del estudiante | índice único parcial `cita(estudiante_id, starts_at)` | 409 `APPOINTMENT_OVERLAP` |
  | Una activa por especialidad | trigger con `RAISE(ABORT,'RN07_SPECIALTY')` | 409 `SPECIALTY_LIMIT` |
  | Bloque abierto, futuro, médico activo, sin penalidad | `INSERT … SELECT … WHERE` en el mismo batch | 409 `SLOT_UNAVAILABLE` / 403 `PENALTY_ACTIVE` |

- **Motivo**: "cita activa por especialidad" depende de la hora actual, que un índice parcial no puede
  evaluar; el trigger la compara con `NEW.updated_at`. Los bloques empiezan siempre en punto o y
  media, así que "cruce" equivale a mismo `starts_at`.
- **Reintentos**: si el bloque ya lo ocupa una cita del mismo estudiante, se responde `200` con esa
  cita (doble clic o reintento tras corte de red).
- **Alternativas**: verificar y luego insertar (carrera); Durable Objects (infraestructura nueva sin
  necesidad).

## R5. Estado del bloque

- **Decisión**: se guarda solo `open` / `closed` (más `retired_at`). "Ocupado" se **deriva** de la
  existencia de una cita activa; la API expone `available`, `occupied` o `unavailable`.
- **Motivo**: una sola fuente de verdad; cancelar o reprogramar libera el bloque sin una segunda
  escritura que pueda desincronizarse.
- **Alternativa**: columna `ocupado` mantenida por triggers (duplica la información).

## R6. Operaciones de la DBU que afectan citas (FR-012)

- **Decisión**: dos pasos. Sin confirmación, la API responde `409 APPOINTMENTS_AFFECTED` con la lista.
  El cliente repite con `confirmedAppointmentIds`. El batch empieza con una **guarda** que aborta si
  hay una cita afectada que el administrador no vio (o si cambió la versión del registro): inserta en
  `guardia_operacion`, cuya columna tiene `CHECK (ok = 1)`, y la vacía al final.
- **Motivo**: un batch de D1 no admite lógica condicional entre sentencias; la guarda hace que todo se
  aplique o nada.
- **Alcance en la feature 001**: `changeUserStatus` y `updateUser` (suspender, desactivar o cambiar la
  especialidad de un médico) pasan a usar la misma guarda, incluida la de versión; si no, las citas se
  marcarían aunque la edición fallara por conflicto de versión.

## R7. Cruces entre plantillas

- **Decisión**: triggers `BEFORE INSERT/UPDATE` en `horario_atencion` que rechazan solapamientos de
  médico o consultorio (máscara de días, rango de minutos y vigencia); además, índices únicos parciales
  en los bloques.
- **Motivo**: los índices de bloques solo cubren las 4 semanas generadas; el trigger cubre toda la
  vigencia, también con dos administradores a la vez.

## R8. Fechas y horas

- **Decisión**: los instantes se guardan en milisegundos UTC (como en 001), incluidas vigencias,
  cierres y `generated_until_at`. La regla semanal (días y minuto del día) se guarda en hora civil de
  Lima. Toda conversión pasa por `src/shared/datetime.ts`, con pruebas.
- **Base**: constitución 1.0.1, principio V.
- **Motivo**: "los lunes de 08:00 a 12:00" no es un instante; convertirlo a UTC cambiaría el día de la
  semana en horarios nocturnos.
- **Implementación**: el desfase se obtiene con `Intl` y `America/Lima`, sin dependencias.
  Funciones nuevas: `limaToUtc`, `utcToLimaParts`, `addLimaDays`, `limaWeekStart`, `monthRange`,
  `academicCycleRange`, `isLateChange` (menos de 86 400 000 ms; 24 h exactas no es tardío).

## R9. Código de cita

- **Decisión**: tabla `contador_cita(year, last_number)` incrementada dentro del mismo batch.
- **Motivo**: correlativo por año sin carreras. Puede dejar huecos si la inserción condicional no
  aplica; el requisito solo exige que no se reutilice.

## R10. Ticket imprimible

- **Decisión**: ruta de la SPA con hoja de estilos de impresión y `window.print()`.
- **Motivo**: cumple FR-021 (guardar como documento desde el diálogo de impresión) sin librerías.
- **Alternativa**: generar PDF en el Worker (dependencia nueva y CPU fuera del plan gratuito).

## R11. Búsqueda e indicadores del estudiante

- **Decisión**: se leen las citas del propio estudiante y se filtran, cuentan y paginan en el Worker
  con `normalizeSearchTerm`.
- **Motivo**: son pocas filas por persona y permite ignorar tildes también en la especialidad.

## R12. Datos de demostración con fechas vigentes

- **Decisión**: `scripts/generate-schedule-seed.ts` produce `seed/seed-schedule.sql` (ignorado por
  git) con fechas relativas al día de ejecución, usando el mismo generador de bloques.
  `db:seed:local` ejecuta ambos archivos. Los consultorios van en una migración porque existen en
  todos los entornos.
- **Motivo**: un seed con fechas fijas caduca en semanas.
