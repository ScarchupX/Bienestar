# Plan de implementación: Atención médica, historial clínico y recetas digitales

**Rama**: `003-clinical-records-prescriptions` | **Fecha**: 2026-12-07 | **Spec**: [spec.md](./spec.md)

**Entrada**: especificación de la feature e indicaciones técnicas de los analistas para
`/speckit.plan` (`docs/PROMPTS.md`, Fase 2, feature 003).

## Resumen

El médico ve su agenda, registra llegada o inasistencia, llena la ficha de seis secciones con
autoguardado, emite recetas y consulta y corrige antecedentes; el estudiante ve su expediente y sus
recetas (CU-09, CU-12, CU-13, CU-14, CU-17; RF11, RF14, RF16–RF20, RF23).

Enfoque: se amplía el Worker único. La consulta se guarda en un `batch` con guarda; la base de datos
hace inmutables los registros clínicos; la autorización se decide por recurso en un solo módulo.
Las decisiones están en [research.md](./research.md).

## Contexto técnico (Technical Context)

**Lenguaje, dependencias, pruebas**: los de las features 001 y 002 (TypeScript `strict`, Hono, Zod,
Drizzle, React 19, React Router, TanStack Query, Tailwind, Vitest). **Sin dependencias nuevas.**

**Almacenamiento**: D1, con dos migraciones nuevas (ver [data-model.md](./data-model.md)).

**Plataforma**: Cloudflare Workers, plan gratuito: 10 ms de CPU por petición, 50 consultas D1 por
invocación, 100 parámetros por sentencia (listas con `json_each`).

**Tipo de proyecto**: aplicación web, SPA y API en un único Worker.

**Rendimiento**: agenda, ficha e historial en menos de 2,5 s en 4G (SC-009); búsqueda en catálogos
en menos de 1 s (SC-008); p95 de la API < 500 ms (RNF02).

**Escala supuesta**: la de la feature 002 (hasta 20 médicos y ~15 000 cuentas). El autoguardado
añade como máximo unas 12 escrituras por minuto y ficha abierta.

**Restricciones**: sin transacciones interactivas en D1; reglas y permisos en el servidor; hora de
Lima; ningún dato clínico en el equipo del usuario ni en los registros técnicos.

## Verificación de la constitución (Constitution Check)

| Principio | Cómo lo cumple este plan | Estado |
|---|---|---|
| I. Spec-Driven | La spec se aclaró y revisó antes del plan; datos y contratos citan FR/RN; el plan no añade requisitos. | ✅ |
| II. Idioma | Interfaz y errores en español; código y columnas en inglés; tablas con el término del dominio. | ✅ |
| III. Cloudflare | Mismo Worker, D1 y Cron; sin servicios externos; sin librería de PDF. | ✅ |
| IV. Seguridad y privacidad | Autorización por recurso (R3), auditoría de accesos y denegaciones (R4), registros técnicos sin datos (R5), nada en el equipo (R9), administrador sin datos clínicos, demo ficticia. | ✅ |
| V. Integridad | FK, `CHECK`, índices únicos y triggers de inmutabilidad; `batch` atómico con guarda; 409 en español; instantes en UTC y plazos en hora de Lima. | ✅ |
| VI. Fidelidad y accesibilidad | Pantallas según `06` y `04`; solo tokens; 375–1440 px; teclado; tarea de verificación visual. | ✅ |
| VII. Calidad | Esquemas Zod compartidos; pruebas por regla y endpoint, matriz de permisos, concurrencia e inmutabilidad. | ✅ |
| VIII. Simplicidad | Cero dependencias nuevas; una sola tabla de auditoría; catálogos filtrados en el cliente. | ✅ |
| IX. Flujo Git | Rama propia, PR a `main`, Conventional Commits y CI mínimo en cada PR (T076). El despliegue automático se exige desde la Fase 3 (constitución 1.1.0). | ✅ |

**IX**: esta feature añade un CI mínimo (`npm run check` en cada PR). La
[enmienda 1.1.0](./constitution-amendment-1.1.0.md), fusionada el 2026-12-08, deja el despliegue
automático para la Fase 3.

**Puerta antes de la Fase 0**: PASA. **Reevaluación tras la Fase 1**: PASA.

## Estructura del proyecto (Project Structure)

### Documentación

```text
specs/003-clinical-records-prescriptions/
├── spec.md · plan.md · research.md · data-model.md · quickstart.md
├── contracts/       # README, agenda, consultations, clinical-record, prescriptions
├── checklists/      # requirements, clinical-privacy
└── tasks.md         # /speckit.tasks
```

### Código (se añade o modifica)

```text
migrations/                          # 0004 tablas y columnas; 0005 triggers, CIE-10, historiales
scripts/generate-clinical-seed.ts    # nuevo → seed/seed-clinical.sql (ignorado por git)

src/shared/
├── clinical.ts                      # nuevo: plazos, etiquetas, rangos, IMC, tipos
├── schemas/clinical.ts              # nuevo
└── errors.ts · roles.ts             # códigos nuevos; menús habilitados

src/worker/
├── app.ts                           # registro de errores sin parámetros (R5); rutas nuevas
├── scheduled.ts                     # + limpieza de borradores vencidos
├── db/schema.ts
├── middleware/role.ts               # + variante clínica que audita el rechazo
├── lib/safe-log.ts                  # nuevo (R5)
├── services/                        # + clinical-access, clinical-audit, agenda, attendance,
│                                    #   drafts, consultations, clinical-record, prescriptions
│                                    #   (cambian affected, appointments, schedules, users)
└── routes/                          # + doctor-agenda, doctor-consultations, doctor-patients,
                                     #   doctor-prescriptions, me-clinical

src/react-app/
├── api/                             # + agenda, consultations, clinical
├── pages/                           # AgendaPage, AttentionPage, ClinicalRecordPage (estudiante),
│                                    # PatientSearchPage, PatientRecordPage, ConsultationPage,
│                                    # attention/ (secciones), print/ (PrescriptionPrintPage,
│                                    # CertificatePrintPage)
├── lib/useDraftAutosave.ts          # nuevo
└── components/                      # + CatalogCombobox, PrescriptionItemsEditor, PatientCard,
                                     #   ConsultationAccordion, ConsultationDetail, PrescriptionCard,
                                     #   PatientRecordDialog, AntecedentsDialog, AddendumForm

tests/worker/                        # clinical-dates, agenda, attendance, drafts, consultations,
                                     # prescriptions, clinical-record, antecedents,
                                     # clinical-authorization, clinical-constraints, affected-arrival,
                                     # error-logging, clinical-access, addenda, performance-clinical;
                                     # se amplían db-constraints, schemas y seed
tests/ui/                            # AgendaPage, AttentionPage, ClinicalRecordPage, PatientRecordPage,
                                     # ConsultationPage, PrescriptionPrintPage, CertificatePrintPage
```

**Decisión de estructura**: la de las features anteriores, sin paquetes ni Workers nuevos.

## Modelo y operaciones clave

- Entidades pedidas por los analistas: `Consulta`, `SignosVitales`, `Diagnostico` (con
  `CodigoCie10`), `Tratamiento`, `Receta`, `DetalleReceta`, `HistorialClinico`, `Antecedente` y
  `AuditoriaClinica`; además `DescansoMedico`, `Adenda`, `BorradorConsulta` y `Medicamento`.
- La consulta y todo lo que la acompaña se guardan en una sola operación por lotes; el historial es
  la lectura de esas consultas, así que queda actualizado a la vez (R1).
- Autorización por recurso: médico, sus citas y sus pacientes según FR-028; estudiante, solo lo
  propio; administrador, nada clínico (R3).
- Receta y constancia se imprimen con CSS de impresión (R13).

## Cambios sobre las features 001 y 002

| Qué | Por qué | Referencia |
|---|---|---|
| Registro de errores en `app.ts` | Hoy puede escribir parámetros de consultas en los registros | R5, FR-035 |
| Trigger de "una cita activa por especialidad" | Bloquearía "Llegó" y "deshacer inasistencia" en citas pasadas | R6 |
| `affected.ts`, `schedules.ts`, `appointments.ts`, `users.ts` | Las citas con llegada no se cancelan, reprograman ni afectan, salvo por el médico | R7, FR-007 |
| Alta de estudiantes (trigger) | Todo estudiante tiene historial | R11, FR-024 |
| `scheduled.ts` | Borrar borradores vencidos | R9, FR-016 |
| Menús y rutas | Habilitar Agenda, Historial y Recetas | FR-032 |

Las pruebas existentes de las features 001 y 002 deben seguir pasando; las que comprueban el menú
"Próximamente" se actualizan.

## Seguimiento de complejidad (Complexity Tracking)

Sin violaciones nuevas de la constitución.

| Riesgo | Seguimiento |
|---|---|
| El cambio del trigger de RN07 reabre un hueco | Repetir las pruebas de reserva y reprogramación y añadir los casos de R6. |
| Triggers y guarda son SQL manual que Drizzle no genera | Pruebas en `clinical-constraints` y revisión de la migración. |
| Drizzle recrea `cita` al generar la migración | Revisar el SQL: solo `ALTER TABLE ADD COLUMN`. |
| Un permiso olvidado expone datos clínicos | Prueba de matriz que recorre todas las rutas clínicas con cada rol. |
| Cuota diaria de escrituras de D1 con el autoguardado | Medir en la demo. |

## Puntos abiertos para los analistas

- En producción el catálogo de medicamentos queda vacío hasta la feature 004: no se podrá recetar.
- `HC-AAAA-NNNN` pasa a 5 dígitos si un año supera 9999 historiales (posible al cargar las cuentas
  existentes).
