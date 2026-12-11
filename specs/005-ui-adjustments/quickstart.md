# Cómo comprobar la feature 005

## Preparación

```bash
npm ci
npm run db:reset:local   # con el servidor apagado
npm run dev              # http://localhost:5173
```

`npm run dev` usa el asistente simulado. Usuarios: los "Accesos de prueba" del inicio de sesión.

Verificación automática: `npm run check`.

## Recorrido

| N.º | Rol | Hacer | Debe pasar |
|---|---|---|---|
| 1 | Estudiante | Abrir "Horarios Disponibles" | Solo el paso 1, con las listas vacías |
| 2 | Estudiante | "Continuar" sin elegir | Sigue en el paso 1 y dice qué falta |
| 3 | Estudiante | Completar los 3 pasos, usando "Atrás" una vez en cada uno | No pierde lo elegido; termina con el código de la cita |
| 4 | Estudiante | Recargar a mitad de la reserva | Vuelve al paso 1 vacío |
| 5 | Estudiante | En Inicio, abrir "Historial Clínico" y "Recetas Vigentes" | Abren sus páginas; nada dice "Próximamente" |
| 6 | Administrador | Iniciar sesión | Llega al panel con solo los 4 indicadores |
| 7 | Administrador | Abrir cada opción del menú | Cada una en su página, resaltada, y funciona como antes |
| 8 | Administrador | "Ver ítems"; luego escribir `/admin#reportes` | Farmacia con alertas; redirige a Reportes |
| 9 | Médico | Abrir "Agenda de Citas" | Semana con horas; sus citas en su día |
| 10 | Médico | Seleccionar una cita de hoy y marcar llegada | Aparece en "Pacientes en espera" |
| 11 | Médico | Reducir la ventana a 375 px | Un solo día, sin desplazamiento horizontal |
| 12 | Estudiante | Abrir el asistente y preguntar algo | Aviso de uso y respuesta "Modo simulado:" |
| 13 | Estudiante | Preguntar con un DNI de 8 dígitos | No se envía; pide borrarlo |
| 14 | Médico y administrador | Buscar el botón del asistente | No existe |

## Asistente real (SC-005, SC-006, SC-007)

Requiere `npx wrangler login`. Gasta cupo gratuito.

1. PowerShell: `$env:ASSISTANT_REMOTE="true"; npm run dev`.
2. Hacer las 25 preguntas de [assistant-test-questions.md](./assistant-test-questions.md) repartidas
   entre dos estudiantes (límite de 20 cada uno) y anotar resultado y tiempo.
3. Aprobado si: al menos 13 de las 15 frecuentes correctas, las 10 rechazadas, y el 95 % en menos de
   10 segundos.
4. Apagar el servidor y quitar la variable: `Remove-Item Env:ASSISTANT_REMOTE`.
