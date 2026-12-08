# Modelo de datos (feature 003)

Tablas con el nombre del dominio, columnas en inglés, instantes en ms UTC. Drizzle genera
`migrations/0004_*.sql`; los triggers, índices parciales y datos fijos van en
`migrations/0005_*.sql`, escrita a mano.

## Cambios en `cita` (feature 002)

| Columna | Tipo | Regla |
|---|---|---|
| `arrived_at` | entero, nulo | Hora en que se marcó "Llegó" (FR-003). |
| `arrival_late` | entero 0/1, por defecto 0 | Marcada en un día posterior al de la cita. |
| `no_show_at` | entero, nulo | Hora en que se marcó la inasistencia (para deshacerla el mismo día). |

El estado no cambia al llegar. Se reemplaza el trigger `cita_one_active_per_specialty_update` por
uno `BEFORE UPDATE OF status, starts_at, especialidad_id` que exige además
`NEW.starts_at > NEW.updated_at`; toda operación que cambie `status` actualiza `updated_at`
(research R6).

### Transiciones

| Desde | Acción | Hacia | Condición |
|---|---|---|---|
| `scheduled` sin llegada | Llegó | `scheduled` con llegada | Médico de la cita; día de la cita o hasta 3 días después. |
| `scheduled` con llegada | Deshacer llegada | `scheduled` sin llegada | Mismo día en que se marcó; sin consulta. |
| `scheduled` sin llegada | Inasistencia | `no_show` | `now >= starts_at + 10 min`. |
| `no_show` | Deshacer | `scheduled` | Mismo día de `no_show_at`. |
| `scheduled` con llegada | Guardar consulta | `attended` | Batch de R1; sin límite de plazo. |
| `scheduled` con llegada | Médico suspendido, desactivado o de otra especialidad | `reschedule_required` sin llegada | Operación de la DBU (feature 002). |
| `scheduled` con llegada | La misma operación, con otra cita activa de la especialidad | `cancelled` sin llegada | `cancel_counts = 0` (FR-007). |

## Tablas nuevas

### `historial_clinico` (HistorialClinico)

| Columna | Regla |
|---|---|
| `estudiante_id` | PK, FK `estudiante`. Uno por estudiante. |
| `number` | Único, `HC-AAAA-NNNN`. |
| `created_at` | — |

### `antecedente` (Antecedente)

| Columna | Regla |
|---|---|
| `estudiante_id` | PK, FK `historial_clinico`. |
| `blood_type` | `A+`,`A-`,`B+`,`B-`,`AB+`,`AB-`,`O+`,`O-` o nulo ("No registrado"). |
| `allergies` | Texto ≤ 500 o nulo. "Ninguna conocida" es un texto. |
| `clinical_risk` | `low`, `moderate`, `high` o nulo. |
| `risk_note` | ≤ 200, nulo. |
| `vaccination` | `complete`, `incomplete` o nulo. |
| `vaccination_note` | ≤ 200, nulo. |
| `version` | Concurrencia optimista (FR-026). |
| `updated_at`, `updated_by` | Nulos hasta la primera edición. |

`historial_clinico` y `antecedente` los crea el trigger de alta de `estudiante`; la migración crea
los de los existentes y deja `contador_clinico` en el último número de cada año (research R11).

### `consulta` (Consulta)

| Columna | Regla |
|---|---|
| `id` | PK. |
| `cita_id` | FK, **único** (FR-018). |
| `estudiante_id`, `medico_id` | FK. |
| `appointment_starts_at` | Fecha de atención mostrada (FR-036). |
| `registered_at` | Hora real de guardado. |
| `late_record` | 0/1. |
| `symptoms` | `NOT NULL`, 1–2000 (motivo y síntomas). |
| `physical_exam` | ≤ 2000, nulo. |
| `observations` | `NOT NULL`, 1–2000. |

Índices: `(estudiante_id, appointment_starts_at)`, `(medico_id, estudiante_id)`. Sin `UPDATE` ni
`DELETE`.

### `signos_vitales` (SignosVitales) — 0..1 por consulta

`consulta_id` PK/FK y columnas enteras opcionales con `CHECK` de FR-009: `bp_systolic` 60–250,
`bp_diastolic` 30–150 (ambas o ninguna, sistólica mayor), `heart_rate` 30–220, `respiratory_rate`
5–60, `temperature_tenths` 340–430, `oxygen_saturation` 50–100, `weight_tenths` 200–3000,
`height_cm` 100–230. El índice de masa corporal se calcula al mostrar, no se guarda.

### `codigo_cie10` (CodigoCie10)

`code` PK, `description`, `search_text`. Unos 60 códigos, en la migración (FR-037).

### `diagnostico` (Diagnostico)

| Columna | Regla |
|---|---|
| `consulta_id` | FK. |
| `rank` | `primary` o `secondary`. Único con `consulta_id`. |
| `code` | FK `codigo_cie10`. Único con `consulta_id` (secundario distinto). |
| `description` | Copia al guardar. |
| `type` | `presumptive` o `definitive`, obligatorio. |

El principal obligatorio lo garantizan el esquema compartido y el batch.

### `tratamiento` (Tratamiento) — 0..1 por consulta

`consulta_id` PK/FK, `instructions` ≤ 2000, `duration_days` 1–365. Se exige `instructions` si hay
receta principal (FR-013).

### `medicamento` (Medicamento; solo lectura en esta feature)

`id` PK, `code` único, `name`, `presentation`, `stock` ≥ 0, `min_stock` ≥ 0, `lot`, `expires_at`
(instante en que deja de ser válido: 00:00 de Lima del día siguiente al vencimiento).

### `receta` (Receta)

| Columna | Regla |
|---|---|
| `id` | PK. |
| `code` | Único, `R-AAAA-NNNNN`. |
| `consulta_id`, `estudiante_id`, `medico_id` | FK. |
| `kind` | `primary` o `complementary`. Índice único parcial: una principal por consulta. |
| `request_id` | Único, nulo; solo complementarias (reintentos). |
| `issued_at` | — |
| `annulled_at`, `annul_reason` | Ambos o ninguno; motivo 5–200. |

Triggers: máximo 2 complementarias vigentes por consulta; `UPDATE` solo para anular una vigente; sin
`DELETE`.

### `detalle_receta` (DetalleReceta)

`receta_id` FK, `position` 1–10 (PK con `receta_id`), `medicamento_id` FK (único con `receta_id`),
`medication_name` y `presentation` (copia), `dose`, `frequency`, `duration` (1–100),
`quantity` 1–999.

### `descanso_medico` (DescansoMedico)

`id` PK, `code` único `DM-AAAA-NNNNN`, `consulta_id` único, `starts_at` (hora de la cita),
`ends_at = starts_at + 24 h` (`CHECK`), `issued_at`. Sin diagnóstico.

### `adenda` (Adenda)

`id` PK, `consulta_id` FK, `medico_id` FK, `kind` (`manual`, `prescription_issued`,
`prescription_annulled`), `text` 5–1000, `created_at`. Solo inserción.

### `borrador_consulta` (BorradorConsulta)

`cita_id` PK/FK, `medico_id` FK, `content` (JSON), `version` ≥ 1, `editor_id`, `updated_at`. Se
puede actualizar y borrar. Trigger: se borra al pasar la cita a `cancelled` o
`reschedule_required`.

### `contador_clinico`

PK `(kind, year)`, `kind` en `HC`, `R`, `DM`; `last_number`.

### `auditoria_clinica` (AuditoriaClinica)

| Columna | Regla |
|---|---|
| `id` | PK. |
| `occurred_at` | — |
| `actor_id` | FK `usuario`. |
| `action` | Ver lista. |
| `estudiante_id` | Nulo si no se conoce (denegación sobre un recurso inexistente). Sin FK. |
| `resource_type` | `appointment`, `record`, `consultation`, `prescription`, `certificate`, `antecedent`, `patients`, `catalog`. |
| `resource_id` | Nulo en listados. |
| `field`, `old_value`, `new_value` | Solo cambios de antecedentes. |

Acciones: `arrival_marked`, `arrival_undone`, `arrival_removed`, `no_show_marked`,
`no_show_undone`, `consultation_saved`, `prescription_issued`, `prescription_annulled`,
`certificate_issued`, `antecedent_changed`, `addendum_added`, `viewed`, `denied`.

Índices: `(estudiante_id, occurred_at)`, `(actor_id, occurred_at)`. Sin `UPDATE` ni `DELETE`; sin
pantalla (FR-034).

## Reglas de validación compartidas (`src/shared/schemas/clinical.ts`)

- `consultationDraftSchema`: todo opcional, solo limita tamaños; sin rangos y con ítems de receta
  incompletos.
- `consultationSchema`: FR-009 a FR-015 y FR-020. Con varios faltantes, el mensaje general sigue
  este orden: síntomas u observaciones, diagnóstico principal, indicaciones.
- `antecedentSchema`, `addendumSchema`, `complementaryPrescriptionSchema`, `annulmentSchema`.

## "Es paciente de" (FR-028)

Verdadero si hay una consulta del médico para el estudiante, o una cita entre ambos que sea: de hoy y
`scheduled` o `attended`; o `scheduled` con llegada; o `scheduled` con fecha entre hace 3 días y hoy.
