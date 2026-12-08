# Guía de validación: feature 004

## Preparación

```bash
npm install
npm run db:reset:local
npm run dev
```

Ingresar con los accesos de prueba (administrador, médico y estudiante). La semilla pone en 0 el corte
de inasistencias, para que las citas de demostración generen faltas.

## Pruebas automáticas

```bash
npm run check
```

## Disparar las tareas programadas en local

Con `npm run dev` activo (usar el puerto que muestre la consola):

```bash
curl "http://localhost:5173/cdn-cgi/handler/scheduled?cron=*/15+*+*+*+*"
curl "http://localhost:5173/cdn-cgi/handler/scheduled?cron=0+5+*+*+*"
```

Cada una responde `ok` (comprobado al implementar, con `vite` y `vite preview`).

## Recorridos

| # | Pasos | Resultado esperado | Spec |
|---|---|---|---|
| 1 | Médico marca la segunda falta del ciclo de un estudiante | Penalidad Activa de 30 días; el estudiante no puede reservar y recibe el aviso | Historia 1 |
| 2 | Cron de 15 min con una cita sin registrar de hace más de 3 días; repetirlo | Una inasistencia "por confirmar", sin penalidad y sin duplicados | Historia 1 |
| 3 | Administrador confirma o justifica la falta | Confirmar la hace computable; justificar la saca de la lista | Historia 2 |
| 4 | Revocar una penalidad sin motivo y con motivo | Se exige; el estudiante vuelve a reservar y no ve el motivo | Historia 2 |
| 5 | Reservar, reprogramar y cancelar; cron de 15 min | Tres avisos en la campana y tres correos en la bandeja simulada | Historia 3 |
| 6 | Cita que empieza en 23,5 h reservada hace más de un día; cron dos veces | Un solo recordatorio | Historia 3 |
| 7 | Ingresar dos lotes (uno vence en 60 días) y dar de baja uno | Alertas y kardex correctos | Historia 4 |
| 8 | Buscar una receta con un código de estudiante equivocado y luego correcto; entregar parcial y total | Mismo mensaje al fallar; estados Parcial y Dispensada; no se puede anular | Historia 5 |
| 9 | Imprimir una receta | Sin diagnóstico | FR-019c |
| 10 | Abrir el panel | Cuatro tarjetas que coinciden con los datos | Historia 6 |
| 11 | Generar los tres reportes, exportar e imprimir | Mismos totales; sin especialidad junto a estudiantes | Historia 7 |

Revisar además 375 px y 1440 px, teclado, y la comparación visual con
`docs/contexto/ui/05-panel-admin-farmacia.png`.

## Producción

El correo queda simulado. Para el envío real: plan Workers Paid, dominio verificado, binding
`send_email` llamado `EMAIL`, `EMAIL_ENABLED=true` y `EMAIL_FROM`.
