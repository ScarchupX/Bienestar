# Guía visual — Bienestar UNSCH (extraída de los prototipos de Google Stitch)

Los valores hex se muestrearon de las capturas en `ui/`. Implementarlos como tokens de Tailwind (`theme.extend.colors`) y variables CSS; **no** usar colores sueltos en los componentes.

## Paleta
| Token | Hex | Uso |
|---|---|---|
| `guinda-700` (primary) | `#5D0104` | Barra lateral, botones primarios, paso activo, encabezados de tarjetas destacadas |
| `guinda-800` | `#5A0000` | Badges sólidos (código HC, CIE-10), fondo de bloque seleccionado |
| `guinda-900` | `#450000` | Pie de la barra lateral, inicio del degradado |
| `rojo-500` (accent) | `#A21D22` | Contador de notificaciones, ítem de menú activo, fin del degradado (`#3A0000 → #A21D22`) |
| `rojo-600` (link) | `#B00000` | Enlaces de acción ("¿Olvidó su contraseña?", "Ver ítems") |
| `fondo` | `#EBEEF3` | Fondo de la aplicación |
| `fondo-publico` | `#8E2428` | Fondo rojizo de las páginas públicas (login, recuperación, activación) |
| `superficie` | `#FFFFFF` | Tarjetas |
| `superficie-sutil` | `#F1F4F9` | Inputs, paneles internos de tarjeta |
| `chip-rosa` | `#F7E8EB` | Etiquetas de especialidad / rol |
| `chip-alerta` | `#FFDEDC` | Estados "Descanso médico", "Suspendido", bloques reservados |
| `exito` | verde suave (≈ `#DDF5E6` fondo / `#1E8E4E` texto) | Bloques libres, estado "Activo", "Atendida" |
| `advertencia` | ámbar suave (≈ `#FFF4D6` / `#9A6B00`) | Stock mínimo |
| Texto principal | ≈ `#1F1A1A` | Cuerpo |
| Texto secundario | ≈ `#5F5A5A` | Descripciones |

Contraste: texto blanco sobre `#5D0104` cumple AA. Verificar los chips con texto `#5D0104` sobre `#F7E8EB`.

## Tipografía (aproximada a la de Stitch)
- Títulos: serif institucional (p. ej. **Source Serif 4** o **Newsreader**), peso 600–700. Ej.: "Expediente Clínico & Farmacología", "Mis Citas Médicas".
- Texto e interfaz: sans humanista (p. ej. **Source Sans 3**), 14–16 px.
- Rótulos de sección: MAYÚSCULAS pequeñas con tracking amplio ("DIRECCIÓN DE BIENESTAR UNIVERSITARIO • ÁREA DE SALUD").
- Códigos (HC-2021-0422, C-2025-0814): monoespaciada.

## Layout común
- **Barra lateral fija** (≈ 360 px en escritorio, colapsable en móvil) color guinda: logo "UNSCH / Bienestar Universitario", bloque "Rol activo" + ID, menú con íconos **según el rol** (estudiante: Inicio, Mis Citas, Horarios Disponibles, Historial Clínico, Recetas Médicas, Mi Perfil; médico: Inicio, Agenda de Citas, Historial Clínico, Mi Perfil; administrador: Panel Administrativo, Usuarios, Horarios de Atención, Correo Simulado, Penalidades, Farmacia, Reportes, Mi Perfil), pie "UNSCH Fundada 1677 · Ayacucho, Perú · v2.4".
- **Barra superior** blanca: migas de pan (Inicio / Dirección de Bienestar / …), botón "Mesa de Partes Virtual" (enlace externo), campana con contador, nombre y rol del usuario con avatar (usar iniciales, no fotos reales).
- **Encabezado de página**: rótulo pequeño + título serif + descripción.
- **Tarjetas KPI** en fila de 4 (rótulo en mayúsculas, número grande, subtexto, ícono en esquina).
- Tarjetas blancas con radio ≈ 12 px y sombra suave; las tarjetas destacadas llevan una franja superior con el degradado guinda→rojo.
- Íconos de línea (p. ej. Lucide).

## Componentes clave por pantalla
- **Login:** tarjeta central con el escudo oficial de la universidad (`public/escudo-unsch.png`), "Universidad Nacional de San Cristóbal de Huamanga", campos correo y contraseña (con mostrar/ocultar), botón guinda "Iniciar Sesión"; panel derecho "Portal Institucional de Salud" y **"Accesos de prueba"** (3 usuarios demo que autocompletan el formulario, solo en entorno demo); horario de atención presencial.
- **Reserva (3 pasos, uno a la vez, con "Continuar" y "Atrás"):** stepper (1 Especialidad & Médico · 2 Fecha & Horario · 3 Confirmación & Ticket); selectores; tarjeta del médico; calendario semanal con cupos por día; cuadrícula de bloques de 30 min por turno mañana/tarde con leyenda (Disponible / Seleccionado / Ocupado / No disponible); panel lateral "Resumen de cita" con motivo opcional, checkbox de aceptación del reglamento y botón "Confirmar Cita Médica"; banner de éxito con código de cita y "Descargar ticket".
- **Mis citas:** KPIs (Total, Próxima activa, Atenciones del año, Faltas/Sanciones), pestañas con conteo (Todas, Programadas, Atendidas, Canceladas), buscador, tarjetas de cita con código, especialidad, estado, médico, fecha, hora, motivo; panel lateral "Reglamento de Bienestar" y tarjeta "¿Tienes una urgencia médica?".
- **Dashboard estudiante:** bienvenida, KPIs, tarjeta "Cita programada vigente" con pase digital (QR), acciones rápidas, especialidades disponibles, avisos y comunicados, normativa de cancelación.
- **Historial clínico:** tarjeta del paciente (HC, grupo sanguíneo, alergias, riesgo, vacunación), pestañas "Historial de consultas" / "Recetas y farmacia", acordeón de atenciones con diagnóstico principal/secundario CIE-10, procedimientos e indicaciones.
- **Portal médico:** estado de consulta y turno, tarjeta del estudiante, secciones numeradas 1–6 de la ficha, búsqueda CIE-10, receta vinculada al inventario, checkbox "Generar descanso médico (24 h)".
- **Panel administrativo:** solo hero guinda y KPIs (población, cuerpo médico, demanda del día, alertas de farmacia). Usuarios (tabla con pestañas por rol y acciones), farmacia (stock mínimo / próximo a vencer), reportes descargables y penalidades tienen cada uno su página en el menú.
- **Agenda del médico** (sin prototipo): calendario semanal en tabla, lunes a sábado en columnas y horas en filas; cada celda dice "Libre", "Cerrado", "Sin atención" o muestra la cita con su estado; al elegir una cita se abre su detalle con las acciones; "Pacientes en espera" al lado. Con menos de 768 px se ve un día.
- **Asistente virtual** (sin prototipo, solo estudiante): botón flotante guinda "Asistente" abajo a la derecha; abre un panel lateral con el aviso de uso, la conversación y un campo de 300 caracteres.

## Estados de cita (chips)
Programada (guinda) · Atendida (verde) · Cancelada (rojo claro) · Inasistencia (ámbar) · Reprogramada (gris).
