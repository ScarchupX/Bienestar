# Checklist de sanciones y privacidad: Gestión administrativa de la DBU

**Propósito**: puerta previa al plan sobre la calidad de los requisitos de inasistencias, penalidades,
acceso del administrador a recetas y permisos; la revisa el autor
**Creado**: 2026-12-08
**Feature**: [spec.md](../spec.md)

**Nota**: generado por `/speckit-checklist`.
**Responsable de la revisión**: marca `[x]` solo cuando el requisito esté bien definido.
**Significado del marcador**: `[x]` aprueba la calidad del requisito, no una implementación.

## Inasistencias

- [x] CHK001 ¿Es compatible la marca automática al vencer el plazo con la feature 003, donde el médico puede marcar la inasistencia después de ese plazo? [Conflicto, Spec §FR-001]
- [x] CHK002 ¿Se define si el médico puede corregir o deshacer una inasistencia que marcó el Sistema? [Gap, Spec §FR-001, §FR-005]
- [x] CHK003 ¿Puede justificarse una inasistencia computable de un ciclo anterior que todavía puede sancionar junto con una confirmada tarde? La lista solo incluye las del ciclo en curso. [Conflicto, Spec §FR-001a, §Casos límite]
- [x] CHK004 ¿Se define si una inasistencia justificada por error puede volver a contar? [Gap, Spec §FR-001a]
- [x] CHK005 ¿Se especifica qué ve el estudiante de cada falta (por confirmar, computable, justificada o perdonada)? [Gap]
- [x] CHK006 ¿Se define si el estudiante recibe aviso de una primera falta, antes de la que sanciona? [Gap, Spec §FR-011]
- [x] CHK007 ¿Está definido desde qué fecha de cita o de marca se consideran "anteriores a la instalación" las faltas que no sancionan? [Claridad, Spec §Supuestos]

## Penalidades

- [x] CHK008 ¿"30 días calendario" y "23:59 del día 30 posterior a su inicio" describen la misma duración, contando o no el día de inicio? [Consistencia, Spec §FR-002]
- [x] CHK009 ¿Se define el estado y el conteo en las tarjetas de una penalidad encadenada que aún no empieza? [Gap, Spec §FR-003, §FR-006]
- [x] CHK010 ¿Queda claro si el estudiante puede reservar entre la creación de una penalidad y su inicio, y cuál es su fecha de fin visible cuando hay varias? [Claridad, Spec §FR-003]
- [x] CHK011 ¿Se especifica cómo se agrupan 3 o más faltas que pasan a ser computables a la vez, y cuáles 2 originan la penalidad? [Gap, Spec §FR-002]
- [x] CHK012 ¿Se define el efecto de deshacer una inasistencia cuya penalidad ya está Cumplida o Revocada? [Edge Case, Spec §FR-005]
- [x] CHK013 ¿Está claro si "perdonadas" (revocación) y "justificada" (falta suelta) tienen el mismo efecto y cómo se distinguen en registros y reportes? [Claridad, Spec §FR-001a, §FR-007]
- [x] CHK014 ¿Se exige registrar autor y fecha de confirmaciones y justificaciones también en el requisito general de auditoría? [Consistencia, Spec §FR-001a, §FR-008]
- [x] CHK015 ¿Se define qué ocurre con las penalidades y faltas de un estudiante desactivado o suspendido administrativamente? [Gap]
- [x] CHK016 ¿Se especifica qué motivo ve el estudiante en su penalidad y en el aviso? [Claridad, Spec §FR-003, §FR-011]
- [x] CHK017 ¿Es medible "en menos de 5 minutos desde que es computable" para todos los orígenes, y compatible con que el estudiante pueda reservar en ese intervalo? [Medibilidad, Spec §SC-001]

## Receta vista por el administrador

- [x] CHK018 ¿Protege la exigencia de "código exacto" si los códigos de receta son correlativos y por tanto adivinables? [Conflicto, Spec §FR-019, feature 003 §FR-022]
- [x] CHK019 ¿La lista de datos visibles al dispensar es cerrada (incluye o excluye N° de historia, especialidad, código de cita, dosis e indicaciones)? [Claridad, Spec §Historia 5, §FR-026]
- [x] CHK020 ¿Se considera que la receta impresa de la feature 003 muestra el diagnóstico principal a quien la recibe en farmacia? [Conflicto, Spec §FR-026]
- [x] CHK021 ¿Se define qué ve el administrador de una receta anulada o ya dispensada por completo? [Completitud, Spec §Historia 5]
- [x] CHK022 ¿Se especifica qué datos guarda el registro de cada apertura y de cada búsqueda sin resultado, dado que la feature 003 solo lo exige para médicos? [Completitud, Spec §FR-026]
- [x] CHK023 ¿El kardex y su CSV tienen definido si la referencia a una receta permite identificar al estudiante? [Claridad, Spec §FR-020]

## Datos sensibles en pantallas, avisos y reportes

- [x] CHK024 ¿Se justifica o limita mostrar la especialidad (p. ej. Psicología) junto al nombre del estudiante en penalidades, faltas y padrón exportado? [Gap, Privacidad, Spec §FR-001a, §FR-025]
- [x] CHK025 ¿Se enumeran las columnas del detalle de citas y del padrón, incluido si llevan nombre y código del estudiante? [Completitud, Spec §FR-022, §FR-023]
- [x] CHK026 ¿El texto libre de justificación o revocación, que puede contener datos de salud, tiene definido quién lo ve y si sale en avisos, reportes o CSV? [Gap, Privacidad, Spec §FR-001a, §FR-007]
- [x] CHK027 ¿Es aceptable y explícito que la bandeja de correo simulada deje al administrador leer los avisos de citas de cada estudiante? [Conflicto, Spec §FR-013, feature 001 §FR-023]
- [x] CHK028 ¿Se define qué datos contienen el correo y la alerta de envío fallido, especialmente especialidad, médico y motivo de la DBU? [Completitud, Spec §FR-009, §FR-014]

## Permisos y registro

- [x] CHK029 ¿La matriz cubre todas las operaciones nuevas: panel, exportar CSV, versión imprimible, registrar dispensación y ver alertas de envío? [Completitud, Spec §FR-026]
- [x] CHK030 ¿Queda claro qué ve el médico, si ve algo, sobre faltas justificadas o penalidades de sus pacientes? [Claridad, Spec §FR-026]
- [x] CHK031 ¿Se define la respuesta ante un acceso denegado sin revelar si el recurso existe, como exige la feature 003? [Consistencia, Spec §SC-009]
- [x] CHK032 ¿Se especifica si los procesos del Sistema (marcar faltas, sancionar, cumplir) quedan registrados de forma distinguible de una acción humana? [Completitud, Spec §FR-001, §FR-008]

## Criterios de aceptación y fallos

- [x] CHK033 ¿Tienen escenario de aceptación el cambio de ciclo, la penalidad encadenada y la confirmación tardía, hoy descritos solo como casos límite? [Cobertura, Spec §Casos límite]
- [x] CHK034 ¿Se define qué ocurre si falla a medias la creación de una penalidad (penalidad, faltas de origen y aviso)? [Recuperación, Gap]
- [x] CHK035 ¿Se definen plazos y recuperación para el proceso automático cuando lleva días sin ejecutarse, de modo que no sancione retroactivamente sin aviso? [Edge Case, Spec §Casos límite, §SC-002]

## Notas

- Deja sin marcar lo que aún requiera corregir la spec y anota el hallazgo en la misma línea.
- `/speckit-implement` lee estos marcadores como puerta y no debe modificarlos.
- Tras corregir la spec, vuelve a revisar los puntos relacionados.
- 2026-12-08: el responsable de la revisión aprobó los 35 puntos; el marcado lo registró el asistente a su pedido.
