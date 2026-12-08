# Guía de validación (feature 003)

Datos y reglas: [data-model.md](./data-model.md). Endpoints: [contracts/](./contracts/README.md).

## Preparación

```bash
npm install
npm run db:reset:local   # migraciones + semilla, incluida la clínica
npm run dev
npm run check            # lint, tipos y pruebas
```

Usuarios de demostración: los "Accesos de prueba" del login (médicos, estudiantes y administrador).
La semilla crea citas de hoy relativas a la hora en que se ejecuta; ejecútala el día de la prueba.

## Flujo principal

| # | Quién | Pasos | Resultado esperado |
|---|---|---|---|
| 1 | Médico | Abrir "Agenda de Citas"; cambiar a semana | Bloques del día en orden; conteo por día |
| 2 | Médico | Marcar "Llegó" en una cita de hoy | Aparece en "Pacientes en espera" |
| 3 | Médico | Inasistencia antes de los 10 min y después | Rechazada con la hora permitida; luego aceptada |
| 4 | Médico | Deshacer la inasistencia | La cita vuelve a Programada |
| 5 | Médico | "Atender"; escribir; cerrar la pestaña y volver | El borrador se recupera con su hora |
| 6 | Médico | Guardar sin síntomas | "Faltan completar síntomas u observaciones" y foco en el campo |
| 7 | Médico | Completar con dos diagnósticos, dos medicamentos y descanso; guardar | Cita Atendida, fuera de la lista, receta y constancia con código |
| 8 | Médico | "Ver Historial Clínico" y buscar al paciente; editar una alergia | Atención visible; "Actualizado por … el …" |
| 9 | Médico | Agregar adenda; emitir receta complementaria; anularla | Adendas bajo la consulta; receta "ANULADA" |
| 10 | Estudiante | "Historial Clínico" y "Recetas Médicas" | Ve la atención, la receta y la constancia; nunca el borrador |
| 11 | Estudiante | Imprimir receta y constancia | Una hoja A4 cada una; la constancia sin diagnóstico |

## Permisos y reglas

| # | Prueba | Resultado esperado |
|---|---|---|
| 12 | Estudiante abre la URL de la receta de otro estudiante | Acceso denegado |
| 13 | Estudiante abre `/historial/{id}` de un paciente | Página de acceso denegado |
| 14 | Médico pide el historial de quien no es su paciente | Acceso denegado |
| 15 | Médico agrega adenda a una consulta ajena | Acceso denegado |
| 16 | Administrador pide cualquier recurso clínico | Acceso denegado |
| 17 | Estudiante cancela una cita con llegada registrada | No se permite |
| 18 | Administrador suspende a un médico con un paciente en espera | Pide confirmación; la cita queda en "Reprogramación requerida" |

Los casos de plazo (3 días, día siguiente, límite exacto de 10 minutos), el doble guardado y la
inmutabilidad se comprueban con las pruebas automáticas, porque no se pueden provocar a mano.

## Verificaciones finales

- Visual contra `docs/contexto/ui/06-portal-medico.png` y `04-historial-clinico-recetas.png`, a 1440 y
  375 px.
- Solo teclado y revisión de accesibilidad en agenda, ficha y expediente (SC-012).
- Con las herramientas del navegador: sin datos clínicos en `localStorage`, IndexedDB ni caché.
