# Guía de validación (feature 002)

Detalle de datos en [data-model.md](./data-model.md) y de la API en [contracts/](./contracts/).
Los comandos marcados *(nuevo)* los crea la implementación.

## Preparar

```bash
npm install
npm run db:reset:local     # migraciones + seed.sql + seed-schedule.sql (nuevo)
npm run dev
```

Cuentas y contraseñas de demostración: las de la feature 001. El estudiante con penalidad activa es
`estudiante10.demo@unsch.edu.pe`.

## Comprobaciones automáticas

```bash
npm run check              # lint + typecheck + pruebas
npx vitest run --project worker tests/worker/datetime.test.ts
```

## Escenarios manuales

| # | Pasos | Resultado esperado |
|---|---|---|
| 1 | Admin → Panel → Gestión de Horarios: crear lunes y miércoles 08:00–12:00 | 8 bloques por día en las próximas 4 semanas |
| 2 | Repetir con rango superpuesto (mismo médico y luego mismo consultorio) | Rechazo que identifica el cruce |
| 3 | Estudiante → Horarios Disponibles: elegir médico y recorrer semanas | Cupos, "Agotado" y "No hay horarios disponibles" después de la ventana |
| 4 | Reservar en 3 pasos e imprimir ticket | Código `C-AAAA-NNNNN`; bloque ocupado |
| 5 | Dos navegadores confirman el mismo bloque | Uno recibe "acaba de ser reservado" y conserva su selección |
| 6 | Reservar otra cita en la misma especialidad, y otra a la misma hora | Ambas rechazadas indicando la cita |
| 7 | Cancelar con ≥ 24 h y con < 24 h | La segunda advierte y queda como tardía; bloques liberados |
| 8 | Reprogramar | Mismo código, etiqueta "Reprogramada", bloque anterior libre |
| 9 | Admin cierra un día con citas | Lista las afectadas; al confirmar quedan en "Reprogramación requerida" |
| 10 | Estudiante afectado reprograma | Vuelve a Programada, sin marca de tardía |
| 11 | Entrar como estudiante con penalidad | Ve motivo y fecha de fin; no puede reservar ni reprogramar |
| 12 | Admin suspende a un médico con citas | Pide confirmación con la lista |
| 13 | Pantallas a 375 px y 1440 px, solo con teclado | Sin desbordamiento; foco visible |

## Cron

Con `npm run dev` en marcha, disparar el proceso programado desde el endpoint local de Cron Triggers
(`/cdn-cgi/handler/scheduled`) y comprobar que la última fecha con bloques avanza y que repetirlo no
duplica nada.

## Instancia de demostración

- Tras desplegar, revisar en el panel de Cloudflare que el cron se ejecute sin superar la CPU y cuántas
  filas escribe al día (cuota sin verificar, research).
