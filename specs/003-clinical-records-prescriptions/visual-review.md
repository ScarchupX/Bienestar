# Revisión visual y de la app en navegador (feature 003)

Fecha: 2026-12-08. Chrome sin interfaz sobre `vite preview` (compilación de producción) con la base
local recién sembrada. Datos ficticios.

## Resultados

| Comprobación | Resultado |
|---|---|
| `axe-core` (WCAG 2.0 y 2.1, A y AA) en agenda, ficha, consulta, pacientes, historial (cerrado y desplegado), antecedentes, adenda, mi historial, mis recetas, receta y constancia | 0 infracciones |
| Desplazamiento horizontal a 1440 y 375 px, mismas pantallas | Ninguno |
| Teclado (Tab) en agenda, ficha e historial de un paciente | Todos los controles alcanzados y con indicador de foco |
| Receta con 10 medicamentos y textos al máximo, en mayúsculas (SC-010) | 1 hoja A4 (antes 2; corregido en `PrescriptionPrintPage.tsx`) |
| Constancia de descanso | 1 hoja A4, sin diagnóstico |
| `localStorage`, `sessionStorage`, IndexedDB y caché tras escribir una ficha | Vacíos |
| Estudiante frente a receta, constancia, consulta o historial de otro | 403 o "acceso denegado" |
| Búsqueda CIE-10 y de medicamentos con 2 caracteres (SC-008) | Menos de 10 ms |
| Agenda, ficha e historial a 375 px con 4G simulada (100 ms, 4 Mbps, sin caché) (SC-009) | Entre 1,9 y 2,1 s |
| Flujo con clics: llegada, ficha, borrador recuperado, guardado, receta, constancia, adenda, antecedentes y vista del estudiante | Correcto, sin excepciones de JavaScript |

## Diferencias con los prototipos

Frente a `06-portal-medico.png` y `04-historial-clinico-recetas.png`:

- Sin fotografías: avatar con iniciales o ícono.
- Sin selector de rol, "Enf. Triage", "Farmacia Central Conectada" ni "Ficha Estudiantil": no
  existen en la especificación.
- La ficha tiene diagnóstico secundario, ocho constantes vitales e índice de masa corporal.
- Fechas en formato `dd/mm/aaaa`.
- Simplificaciones que se pueden mejorar: las atenciones desplegadas se muestran como bloques de
  texto (sin tarjetas de diagnóstico con etiqueta CIE-10), sin ícono por especialidad, y las pestañas
  del expediente van bajo la tarjeta del paciente y no junto al título.

## Prueba del usuario

2026-12-08: el responsable del proyecto probó la app y la aprobó. Observación para mejorar más
adelante: el diseño del historial clínico es demasiado simple.

## Pendiente

- SC-001 (atención completa en menos de 5 minutos): requiere que una persona la cronometre.
- No se recorrieron a mano en el navegador los pasos 3, 4, 9 (complementaria y anulación), 17 y 18
  de [quickstart.md](./quickstart.md); sus reglas tienen pruebas automáticas.
- No se probó con un lector de pantalla ni en un teléfono físico.
- La spec no se marca como "Implementada" hasta cerrar lo anterior (T074).
