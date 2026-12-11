# Modelo de datos (feature 005)

Solo hay una tabla nueva. Las demás historias no cambian datos.

## `uso_asistente` — cuántas preguntas hizo cada estudiante en un día (FR-021, FR-022)

| Columna | Tipo | Reglas |
|---|---|---|
| `usuario_id` | texto, NOT NULL | FK a `usuario.id` |
| `day` | texto, NOT NULL | Fecha civil de Lima `AAAA-MM-DD` |
| `questions` | entero, NOT NULL | `CHECK (questions BETWEEN 0 AND 20)` |

Clave primaria (`usuario_id`, `day`). **No guarda el texto** de preguntas ni respuestas (FR-019b).

Transiciones: la fila se crea con 1 en la primera pregunta del día; suma 1 por pregunta; resta 1 si el
servicio de IA falla. El día nuevo usa una fila nueva, así que no hay tarea programada de reinicio.

## Datos que no se persisten

- **Conversación**: lista de mensajes `{ role: "user" | "assistant", content }` en memoria del
  navegador.
- **Paso de la reserva**: estado de la página; se pierde al recargar (FR-003a).

## Cambio de forma en una respuesta existente

`AgendaWeek.days[]` pasa de `{ date, appointments: number }` a `{ date, slots: AgendaSlot[] }`.
`AgendaSlot` no cambia. Dentro de un horario, la cita vigente (Programada, Atendida o Inasistencia) va
primero (FR-012a).
