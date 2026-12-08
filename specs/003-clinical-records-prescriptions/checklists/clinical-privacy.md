# Checklist de requisitos: privacidad clínica, ficha de atención, auditoría y trazabilidad

**Propósito**: revisar la calidad de los requisitos de la feature 003 antes del plan. Evalúa lo que
está escrito en la especificación, no el funcionamiento del sistema.
**Creada**: 2026-12-07
**Feature**: [spec.md](../spec.md)

**Nota**: generada con `/speckit-checklist`. Profundidad estándar, para quien revisa la
especificación (analistas) antes de `/speckit-plan`.
**Propiedad de la revisión**: marca `[x]` solo cuando quien revisa considere que el criterio de
calidad del requisito se cumple. `[x]` no significa que algo esté implementado.

## Privacidad: quién puede ver qué

- [x] CHK001 ¿Es coherente la definición de "paciente" (consulta suya o cita "ese día") con el registro tardío, en el que el médico llena la ficha hasta 3 días después y aún no tiene consulta ni cita ese día? [Conflicto, Spec §FR-028, §FR-003a, §FR-008]
- [x] CHK002 ¿Se especifica qué estados de la cita de hoy convierten al estudiante en paciente (programada, cancelada, inasistencia, reprogramación requerida)? [Claridad, Spec §FR-028]
- [x] CHK003 ¿Está definido cuánto dura el acceso de un médico que atendió una vez al estudiante y qué ocurre si cambia de especialidad? [Cobertura, Hueco]
- [x] CHK004 ¿Se especifica para qué citas de la agenda (pasadas, futuras, canceladas) puede verse el motivo de consulta? [Claridad, Spec §FR-001, §FR-033]
- [x] CHK005 ¿Queda definido qué datos clínicos incluye la constancia de descanso, considerando que el estudiante puede entregarla a terceros y hoy muestra el diagnóstico principal? [Ambigüedad, Spec §FR-023]
- [x] CHK006 ¿Hay requisitos sobre datos clínicos que permanezcan en el equipo del médico (borrador sin conexión, caché, cierre de sesión en un equipo compartido)? [Hueco, Spec §FR-016]
- [x] CHK007 ¿Está definido quién puede ver el borrador de un médico suspendido o desactivado y cuánto tiempo se conserva? [Cobertura, Spec §FR-016, Casos límite]
- [x] CHK008 ¿Se exige que los mensajes de error y los registros técnicos no contengan datos clínicos? [Hueco, Spec §FR-035]
- [x] CHK009 ¿Cubre la matriz de acceso todas las operaciones descritas, incluidas anular una inasistencia, buscar pacientes, ver borradores y consultar los catálogos? [Completitud, Spec §FR-033]

## Completitud de la ficha de atención

- [x] CHK010 ¿Se aclara si "motivo de consulta" y "síntomas" son un solo campo obligatorio o dos? [Claridad, Spec §FR-010, §FR-015]
- [x] CHK011 ¿Se define qué datos del estudiante muestra la sección 1 además de las constantes vitales (por ejemplo, edad o sexo)? [Hueco, Spec §FR-008, §FR-009]
- [x] CHK012 ¿Están definidas la precisión de las constantes vitales y la relación entre presión sistólica y diastólica (ambas o ninguna)? [Claridad, Spec §FR-009]
- [x] CHK013 ¿Se especifican longitudes y formatos de indicaciones del tratamiento, dosis, frecuencia, duración y cantidad máxima? [Completitud, Spec §FR-013, §FR-020]
- [x] CHK014 ¿Hay mensaje y comportamiento definidos cuando faltan las indicaciones del tratamiento en una ficha con receta? [Hueco, Spec §FR-013, §FR-015]
- [x] CHK015 ¿Está definido si el tipo de diagnóstico (presuntivo o definitivo) tiene un valor inicial o debe elegirse? [Claridad, Spec §FR-012]
- [x] CHK016 ¿Es medible "a los pocos segundos" y coincide con el límite de 10 segundos de pérdida? [Medibilidad, Spec §FR-016, §SC-002]
- [x] CHK017 ¿Se define qué ocurre cuando el mismo borrador se edita desde dos equipos a la vez? [Cobertura, Spec §FR-016, Casos límite]
- [x] CHK018 ¿Está definido el inicio de las 24 horas del descanso médico cuando la consulta es de registro tardío, y si puede otorgarse después de guardar? [Claridad, Spec §FR-014, §FR-003a]

## Llegada, inasistencia y plazos

- [x] CHK019 ¿Hay un requisito para corregir una llegada marcada por error, dado que con llegada la cita solo puede terminar Atendida? [Hueco, Spec §FR-007, Casos límite]
- [x] CHK020 ¿Qué ocurre con una cita con llegada registrada cuya consulta no se guarda dentro de los 3 días? [Hueco, Spec §FR-003a, §FR-006]
- [x] CHK021 ¿Es coherente permitir marcar una inasistencia días después con que solo pueda deshacerse el mismo día de la cita? [Conflicto, Spec §FR-005, Casos límite]
- [x] CHK022 ¿Está definido qué pasa con una cita con llegada registrada si el administrador cierra el horario o suspende al médico (feature 002)? [Conflicto, Spec §FR-007]
- [x] CHK023 ¿Se precisa el límite exacto de "3 días calendario" (si incluye el tercer día y hasta qué hora)? [Claridad, Spec §FR-003a, §FR-022a]
- [x] CHK024 ¿Coincide el inicio del plazo de la receta complementaria entre "después de la atención" y "guardada hace menos de 3 días"? [Conflicto, Spec §FR-022a, Historia 3 escenario 6]
- [x] CHK025 ¿Se define qué fecha y hora figuran como "de atención" en una consulta de registro tardío (la de la cita o la del guardado)? [Ambigüedad, Spec §FR-017, §FR-003a]

## Auditoría

- [x] CHK026 ¿Está definido si abrir una consulta, receta o constancia sueltas se registra, además de abrir el historial? [Cobertura, Spec §FR-029]
- [x] CHK027 ¿Se especifica quién puede consultar los registros de acceso y de cambios, y desde dónde? [Hueco, Spec §FR-029, §FR-034]
- [x] CHK028 ¿Se exige que los registros de auditoría no puedan modificarse ni borrarse y se define cuánto se conservan? [Hueco, Spec §FR-034]
- [x] CHK029 ¿Hay requisitos sobre registrar los intentos de acceso denegado a datos clínicos? [Hueco, Spec §FR-035]
- [x] CHK030 ¿Puede verificarse objetivamente que cada evento listado guarda autor y hora, incluidos el registro tardío y la anulación de una inasistencia? [Medibilidad, Spec §FR-034]

## Trazabilidad consulta – historial – receta

- [x] CHK031 ¿Hay un requisito para anular una receta emitida con un error, o se declara que solo se corrige con una adenda y sigue imprimible? [Hueco, Spec §FR-019, §FR-022]
- [x] CHK032 ¿Incluye la receta impresa las referencias para rastrearla (código de cita, N° de historia, marca de complementaria)? [Completitud, Spec §FR-023]
- [x] CHK033 ¿Está definido el formato y la unicidad del código de la constancia de descanso, como lo está el de la receta? [Consistencia, Spec §FR-022, §FR-023]
- [x] CHK034 ¿Se limita cuántas recetas complementarias admite una consulta y si pueden repetir medicamentos de la principal? [Cobertura, Spec §FR-022a, §FR-020]
- [x] CHK035 ¿Se define si pueden recetarse medicamentos sin stock o vencidos, además del aviso de stock mínimo? [Cobertura, Spec §FR-021, RN12]
- [x] CHK036 ¿Es un requisito, y no solo un supuesto, que cada estudiante nuevo o existente tenga su historial clínico y desde cuándo? [Suposición, Spec §FR-024, Supuestos]

## Consistencia general

- [x] CHK037 ¿Incluye la lista de requisitos de la entrada a RF14, que FR-004 y FR-005 usan? [Consistencia, Spec §Entrada, §FR-004]

## Notas

- Revisión del 2026-12-07, hecha por Claude a pedido del analista, contra `spec.md`: 35 de 37
  cumplían. CHK013 y CHK025 se cerraron al añadir a la spec (FR-013, FR-025, FR-027 y FR-036) los
  límites y la fecha de atención aprobados: 37 de 37.
- Marca `[x]` solo tras revisar que el criterio de calidad se cumple.
- Deja sin marcar lo que aún necesite aclaración o corrección; anota el hallazgo junto al ítem.
- `/speckit-implement` lee el estado de estas casillas como condición previa y no las modifica.
- `checklists/requirements.md` tiene su propio ciclo, a cargo de `/speckit-specify` y
  `/speckit-clarify`.
