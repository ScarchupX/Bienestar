# Plan de implementación: Gestión administrativa de la DBU

**Rama**: `004-dbu-management` | **Fecha**: 2026-12-08 | **Spec**: [spec.md](./spec.md)

**Estado**: Aprobado (2026-12-08)

**Entrada**: especificación de la feature e indicaciones técnicas de los analistas para
`/speckit.plan` (`docs/PROMPTS.md`, Fase 2, feature 004).

## Resumen

Penalidades automáticas y su revisión, notificaciones en la aplicación y por correo, inventario por
lotes con dispensación, panel de control y reportes (CU-10, CU-11, CU-16, CU-18; RF13–RF15, RF22,
RF24).

Enfoque: se amplía el Worker único. Las penalidades se crean en el mismo `batch` que el hecho que las
causa; las notificaciones las crea la base de datos; las tareas programadas hacen lo que depende del
tiempo. Decisiones en [research.md](./research.md).

## Contexto técnico (Technical Context)

**Lenguaje, dependencias, pruebas**: los de las features anteriores (TypeScript `strict`, Hono, Zod,
Drizzle, React 19, React Router, TanStack Query, Tailwind, Vitest). **Sin dependencias nuevas.**

**Almacenamiento**: D1, migraciones `0006` a `0008` ([data-model.md](./data-model.md)).

**Plataforma**: Cloudflare Workers, plan gratuito (10 ms de CPU por petición, 50 consultas D1 por
invocación): trabajo en sentencias de conjunto y lotes acotados. El correo real es opcional y de pago.

**Tipo de proyecto**: aplicación web, SPA y API en un único Worker.

**Rendimiento**: panel < 2,5 s en 4G y reporte de un año < 5 s (SC-008); aviso en la campana < 1 min
(SC-004); p95 de la API < 500 ms (RNF02).

**Escala supuesta**: ~15 000 cuentas, ~100 citas al día, hasta 20 médicos.

**Restricciones**: sin transacciones interactivas en D1; reglas y permisos en el servidor; hora de
Lima; el administrador sin datos clínicos.

## Verificación de la constitución (Constitution Check)

| Principio | Cómo lo cumple este plan | Estado |
|---|---|---|
| I. Spec-Driven | Spec, plan y tareas aprobados y checklist revisado (2026-12-08); datos y contratos citan FR. | ✅ |
| II. Idioma | Interfaz y errores en español; código en inglés; tablas con el término del dominio. | ✅ |
| III. Cloudflare | Mismo Worker, D1 y Cron; correo tras un puerto con adaptador simulado por defecto. | ✅ |
| IV. Seguridad y privacidad | Rutas por rol; receta con dos códigos y auditoría; notas de justificación solo para el administrador; reportes sin datos clínicos. | ✅ |
| V. Integridad | FK, `CHECK`, índices únicos, triggers y `batch` con guardas; 409 en español; plazos en hora de Lima. | ✅ |
| VI. Fidelidad y accesibilidad | Panel según `05`; solo tokens; 375–1440 px; teclado; verificación visual. | ✅ |
| VII. Calidad | Esquemas compartidos; pruebas por regla y endpoint, matriz de permisos, concurrencia e idempotencia. | ✅ |
| VIII. Simplicidad | Cero dependencias nuevas; gráficos con CSS; sin colas externas. | ✅ |
| IX. Flujo Git | Rama propia, PR a `main`, Conventional Commits y CI. | ✅ |

**Puerta antes de la Fase 0**: PASA. **Reevaluación tras la Fase 1**: PASA, sin violaciones.
**IX**: si el primer despliegue (Fase 3) es posterior a este merge, el despliegue automático aún no es
exigible.

## Estructura del proyecto (Project Structure)

### Documentación

```text
specs/004-dbu-management/
├── spec.md · plan.md · research.md · data-model.md · quickstart.md
├── contracts/       # README, penalties, notifications, pharmacy, reports
├── checklists/      # requirements, sanctions-privacy
└── tasks.md         # /speckit.tasks
```

### Código (se añade o modifica)

```text
wrangler.jsonc                       # dos crons; EMAIL_ENABLED; binding de correo comentado
migrations/                          # 0006 tablas; 0007 triggers, lotes iniciales y corte; 0008 avisos
scripts/                             # semillas: lotes, faltas, penalidades, notificaciones

src/shared/
├── penalties.ts · notifications.ts · pharmacy.ts · reports.ts   # nuevos: tipos y reglas puras
├── schemas/dbu.ts · csv.ts          # nuevos
└── clinical.ts · errors.ts · appointments.ts  # estado de entrega, códigos nuevos, falta justificada

src/worker/
├── scheduled.ts · env.ts · db/schema.ts · app.ts
├── email/cloudflare-email-sender.ts # nuevo
├── services/                        # + absences, notifications, email-queue, pharmacy,
│                                    #   dispensing, reports, dashboard
│                                    #   (cambian penalties, attendance, agenda, prescriptions,
│                                    #   consultations, clinical-record)
└── routes/                          # + admin-penalties, admin-pharmacy, admin-reports,
                                     #   me-notifications

src/react-app/
├── api/                             # + penalties, notifications, pharmacy, reports
├── layout/NotificationBell.tsx      # bandeja real
├── pages/AdminPanelPage.tsx         # tarjetas y tres secciones nuevas
├── pages/admin/                     # PenaltiesSection, AbsencesList, PharmacySection,
│                                    # KardexDialog, DispenseDialog, ReportsSection
├── pages/print/                     # ReportPrintPage; receta sin diagnóstico
└── components/BarChart.tsx          # nuevo

tests/worker/ · tests/ui/            # por regla, endpoint, permiso y pantalla
```

**Decisión de estructura**: la de las features anteriores, sin paquetes ni Workers nuevos.

## Cambios sobre las features 001–003

| Qué | Por qué | Referencia |
|---|---|---|
| `attendance.ts`, `agenda.ts` | El médico no marca pasado el plazo ni deshace marcas del Sistema; la marca crea la falta y, si toca, la penalidad | FR-001, FR-002, R2 |
| `penalties.ts` | Muestra el fin de la última penalidad encadenada | R3 |
| "Mis Citas" y detalle de cita | Etiqueta "Inasistencia justificada" | FR-007a |
| Receta impresa | Sin diagnóstico | FR-019c, R10 |
| `prescriptions.ts`, `consultations.ts`, `clinical-record.ts` | Stock y vencimiento por lotes; stock mínimo con disponible ≤ mínimo; estado de entrega; no anular ni ofrecer anular lo entregado | FR-016, FR-019a, FR-019b |
| `scheduled.ts`, `wrangler.jsonc` | Pasa de un cron a dos | R1 |
| Triggers sobre `cita` | Toda reserva o cambio genera notificación | R4 |
| `NotificationBell`, Panel Administrativo | Contenido real y secciones nuevas | FR-012, FR-021 |

Las pruebas de las features 001–003 deben seguir pasando; se actualizan las del plazo de inasistencia,
la receta impresa, el stock, el cron y la campana vacía.

## Orden de entrega

1. Migraciones y esquema. 2. Penalidades (historias 1 y 2). 3. Notificaciones (3). 4. Farmacia y
dispensación (4 y 5). 5. Panel (6). 6. Reportes (7).

## Seguimiento de complejidad (Complexity Tracking)

Sin violaciones de la constitución.

| Riesgo | Seguimiento |
|---|---|
| Los triggers de notificación disparan en un cambio no previsto (p. ej. deshacer una inasistencia) | Prueba por cada transición de `cita`, incluidas las que no deben avisar. |
| Drizzle recrea `penalidad`, `medicamento` o `cita` | Revisar el SQL de `0006`: solo `CREATE` y `ADD COLUMN`. |
| CPU del plan gratuito en la tarea programada y en el CSV anual | Medir con volumen realista (research R9). |
| Un permiso olvidado en las rutas nuevas | Prueba de matriz que recorre cada ruta con cada rol. |
| Columnas antiguas de stock leídas por error | Búsqueda en el código y prueba con valores que no coincidan. |

## Puntos abiertos para los analistas

- `checklists/sanctions-privacy.md` está aprobado, pero la spec no define lo que preguntan CHK006
  (aviso de la primera falta), CHK015 (estudiante desactivado) y CHK027, ni tiene los escenarios que
  pide CHK033.
- El checklist que sugieren los analistas (procesos automáticos, reportes, inventario) no se ha hecho.
- El aviso de correo en la bandeja simulada deja al administrador ver los datos de cada cita (CHK027).
