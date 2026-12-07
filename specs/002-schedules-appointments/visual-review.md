# Verificación visual, accesibilidad y recorrido (feature 002)

Fecha: 2026-12-07. Entorno local con los datos de demostración, Microsoft Edge sin interfaz, anchos
de 1440 y 375 px. Tareas T076 y T078 a T081.

## Diferencias corregidas

| Pantalla | Diferencia encontrada | Corrección |
|---|---|---|
| `/horarios` | Se leía "Turno Turno mañana" | Encabezados y tarjeta del médico sin la palabra repetida |
| `/horarios` | Tres columnas | Dos columnas como el prototipo: criterios, calendario y bloques; resumen y urgencias al lado |
| `/horarios` | Los pasos no mostraban lo elegido | Cada paso indica especialidad y médico, fecha y hora, y ticket |
| `/horarios` | "Disponibles" y "Ocupados" sin periodo visible | Se indica "En el mes mostrado" |
| `/citas` | Pestaña activa en blanco | Pestaña activa en guinda |
| `/citas` | Reglamento sin íconos | Un ícono por regla |
| `/citas` | Las canceladas no se distinguían | Fondo atenuado |
| `/citas` y detalle | Punto doble tras el motivo de la DBU | Se quita el punto final del motivo |
| `/inicio` | Solo el primer nombre | Nombres completos |
| `/inicio` | Indicador de programadas sin la próxima | "Próxima: especialidad" |
| `/inicio` | Especialidades sin ícono | Un ícono por especialidad |
| Todas | "Dr." para todo el personal médico | "Dr(a)." (no se conoce el género) |
| Horarios (admin) | Un cierre de día completo decía "00:00 a 24:00" | "Todo el día" |

## Diferencias deliberadas

Las de `spec.md`, sección "Supuestos": sin código QR, "Avisos y Comunicados", "Descargar Reglamento
PDF", "Historial Anual", lista de espera, "Colegiatura Habilitada", RNE, fotografías, datos de
matrícula ni conmutador de rol; "Pre-agendado" se muestra como "Programada"; códigos `C-AAAA-NNNNN`;
sin anexos telefónicos; sin nombres ni datos personales de los prototipos; no se afirma que se envió
un correo; la penalidad es de 30 días.

Además, sin respaldo en un requisito:

- `/inicio`: sin "Estudiante Regular", la línea "Habilitado para todos los servicios", "Ver
  catálogo", la ubicación y central telefónica, ni el pie sobre la Ley 26842 y el cifrado.
- `/inicio`: los indicadores no muestran textos valorativos ("Historial impecable", "Bajo control").
- `/citas`: "Atenciones del año" en lugar de "Atenciones 2025" (el texto del requisito).
- `/horarios`: se añaden las tarjetas "Disponibles" y "Ocupados" (FR-009), que el prototipo 01 no
  muestra.

## Accesibilidad (T076, SC-012)

- `axe-core` (reglas WCAG 2.0 y 2.1, niveles A y AA) en inicio, mis citas, horarios, cancelar,
  reprogramar, detalle y panel administrativo, a 1440 y 375 px: sin hallazgos tras corregir la lista
  de definición de las tarjetas de cita.
- Reservar, cancelar y reprogramar solo con teclado, con foco visible: correcto.
- Sin desplazamiento horizontal en las vistas revisadas.
- No se probó con lector de pantalla.

## Recorrido de `quickstart.md` (T078)

| Escenario | Resultado |
|---|---|
| 1. Crear horario lunes y miércoles | Correcto: 8 bloques por día, 4 semanas (el primer día ya había pasado a la hora de la prueba) |
| 2. Cruce de médico y de consultorio | Rechazados ambos |
| 3. Navegar semanas | Correcto; sin cupos fuera de la ventana publicada |
| 4. Reservar y ticket | Correcto |
| 5. Dos confirman el mismo bloque | Una reserva y un rechazo con aviso |
| 6. Misma especialidad y misma hora | Rechazadas ambas |
| 7. Cancelar | Correcto con 24 h o más; el aviso con menos de 24 h queda cubierto por las pruebas automáticas |
| 8. Reprogramar | Correcto; conserva el código |
| 9. Cerrar un día con citas | Pide confirmación y aplica |
| 10. Reprogramar la cita afectada | Correcto; no cuenta como tardía |
| 11. Estudiante con penalidad | Ve motivo y fecha de fin |
| 12. Suspender un médico con citas | Pide confirmación (la aplicación queda cubierta por las pruebas automáticas) |
| 13. 375 y 1440 px con teclado | Correcto |
| Cron | Responde 200 y repetirlo no duplica bloques. El avance de la ventana al pasar los días no se puede provocar a mano; lo cubren las pruebas automáticas |

Los escenarios 2, 5, 6, 9, 10 y 12 se ejecutaron contra la API, no pulsando en la interfaz.
