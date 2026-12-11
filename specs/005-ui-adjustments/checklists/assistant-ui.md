# Lista de revisión: asistente virtual y pantallas (feature 005)

**Propósito**: revisar que los requisitos estén completos y claros antes del plan (versión corta)
**Creada**: 2026-12-10
**Feature**: [spec.md](../spec.md)

**Nota**: lista generada con `/speckit-checklist`. La marca quien revisa: `[x]` significa que el
requisito está bien escrito, no que ya esté programado.

## Asistente virtual: privacidad y seguridad

- [x] CHK001 ¿Está definido de dónde sale la "información oficial" con la que responde el asistente y qué incluye (horarios, lugar de atención, reglas)? [Completitud, Spec §FR-017]
- [x] CHK002 ¿Está dicho qué pasa con los datos que el bloqueo no detecta (nombres, síntomas escritos con palabras) y si el servicio de IA guarda lo que recibe? [Privacidad, Vacío, Spec §FR-019a]
- [x] CHK003 ¿Está claro cuándo se reinicia el límite de 20 preguntas y si cuentan las que fallan? [Claridad, Spec §FR-022]
- [x] CHK004 ¿Está definido cuándo responde el asistente real y cuándo el simulado, y qué contesta el simulado? [Claridad, Spec §FR-024]
- [x] CHK005 ¿Están definidas las preguntas de prueba con las que se medirá si el asistente responde bien? [Medibilidad, Spec §SC-005, §SC-006]

## Pantallas

- [x] CHK006 ¿Está definido qué pasa con lo elegido en la reserva si el estudiante recarga la página o sale y vuelve? [Caso límite, Vacío, Spec §FR-003]
- [x] CHK007 ¿Está definido qué horas muestra el calendario y cómo se ve un horario con más de una cita (p. ej. una cancelada y otra nueva)? [Completitud, Spec §FR-012]
- [x] CHK008 ¿Está definido a partir de qué ancho de pantalla el calendario muestra un solo día? [Claridad, Spec §FR-012]
- [x] CHK009 ¿Están escritas las condiciones en las que el administrador ve "Correo Simulado"? [Ambigüedad, Spec §FR-007, §Supuestos]
- [x] CHK010 ¿Es coherente "llegar a cualquier función con 1 solo clic" con el celular, donde primero hay que abrir el menú? [Consistencia, Spec §SC-003]

## Notas

- 2026-12-10: los 10 puntos se resolvieron en la especificación y los analistas los aprobaron.

- Marcar `[x]` solo cuando la revisión confirme que el criterio se cumple.
- `/speckit-implement` lee estas casillas antes de empezar y no las modifica.
