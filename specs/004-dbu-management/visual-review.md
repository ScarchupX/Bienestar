# Revisión visual y de la app en navegador (feature 004)

Fecha: 2026-12-08. Chrome sin interfaz sobre `vite preview` (compilación de producción) con la base
local recién sembrada. Datos ficticios.

## Resultados

| Comprobación | Resultado |
|---|---|
| `axe-core` (WCAG 2.0 y 2.1, A y AA) en panel, diálogos de farmacia, penalidades e inasistencias, campana, reportes, reporte imprimible y recetas del estudiante | 0 infracciones (tras corregir dos) |
| Desplazamiento horizontal a 1440 y 375 px, mismas pantallas y dentro de los diálogos | Ninguno |
| Teclado (Tab) en el panel: las cinco secciones con controles | Todos los controles visitados tienen indicador de foco |
| Reporte de citas impreso (33 citas) | 2 hojas A4 con título, periodo, filtros, fecha, autor, totales, gráfico y tabla |
| Excepciones de JavaScript durante el recorrido | Ninguna |

## Corregido durante la revisión

- A 375 px el panel de la campana se salía por la izquierda de la pantalla (`NotificationBell.tsx`).
- El nombre accesible de la campana pasa de "Notificaciones (1 sin leer)" a "Notificaciones, 1 sin
  leer": `axe` no cuenta lo escrito entre paréntesis.
- A 375 px la tabla del reporte imprimible creaba una zona desplazable sin acceso por teclado; ahora
  el texto se ajusta.

## Diferencias con el prototipo

Frente a `05-panel-admin-farmacia.png`:

- Las secciones nuevas van debajo de las existentes, sin moverlas (FR-021), cada una a todo el ancho.
- Tarjetas con los datos reales del día: sin porcentaje de variación, "censo", descansos ni almacén.
- La farmacia muestra el inventario completo por lotes con sus alertas; no hay "Generar Orden
  Compra", "Iniciar Devolución", consumo promedio ni "Capacidad de Abastecimiento".
- Los reportes se generan con periodo y filtros (CSV e impresión), no como descargas fijas en PDF/XLS;
  no hay "Certificado Estadístico Global".
- Penalidades sin panel de "Mesa de Partes Virtual" ni solicitudes de descargo: el trámite queda fuera
  del alcance.
- Sin "Periodo Académico", "Sincronizar SGA", fotografías ni selector de rol: no están en la
  especificación.

## No comprobado

- Lector de pantalla real y navegadores distintos de Chrome.
- Impresión en papel.
