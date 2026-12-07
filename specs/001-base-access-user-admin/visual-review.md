# Revisión visual, de accesibilidad y de adaptabilidad — Feature 001

**Fecha**: 2026-12-07 · **Tareas**: T106, T107, T111 · **Método**: capturas de Chrome sin interfaz
(protocolo DevTools) de `vite preview` con la D1 local sembrada, a 375, 768, 1024 y 1440 px, en
`/login`, `/recuperar`, `/activar`, `/inicio`, `/perfil` y `/admin#usuarios`; medición de
`scrollWidth − innerWidth` en cada combinación.

## T111 — Comparación con los prototipos

### `/login` frente a `docs/contexto/ui/07-login.png`

| Elemento | Prototipo | Implementación | Decisión |
|---|---|---|---|
| Estructura | Login dentro de la barra lateral y la barra superior | Página pública sin barra lateral ni superior | Excepción de la spec (T062): sin sesión no hay menú ni usuario |
| Tarjeta central | Escudo, "FUNDADA EN 1677 • AYACUCHO, PERÚ", nombre de la universidad, DBU, chip "SISTEMA INTEGRADO DE CITAS MÉDICAS" | Igual, mismos textos, Source Serif 4 en el título | Coincide |
| Escudo | Escudo oficial de la UNSCH | Escudo genérico (`public/escudo.svg`) | Intencional: no se usa la imagen institucional real |
| Campos | Correo con ayuda, contraseña con mostrar u ocultar y "¿Olvidó su contraseña institucional?" | Igual | Coincide |
| Botón | Guinda, "Iniciar Sesión" con ícono | Igual | Coincide |
| Pie de la tarjeta | "Conexión Segura SSL • Servidores Campus Universitario UNSCH" | "Conexión segura HTTPS • Dirección de Bienestar Universitario" | Corregido el texto: el servicio no está en servidores del campus |
| Panel guinda derecho | "Portal Institucional de Salud Estudiantil y Docente" | Igual | Coincide |
| "Accesos de Prueba" | 3 cuentas con chip de rol y flecha; etiqueta "DEMO v2.4" | 3 cuentas ficticias; etiqueta "DEMO v{versión}" | Coincide (datos ficticios, constitución IV) |
| Horario presencial | Pabellón de Bienestar, Lun–Vie 07:30–16:30 | Igual | Coincide |

### `/admin#usuarios` frente a la sección "Gestión de Usuarios, Roles y Permisos" de `05-panel-admin-farmacia.png`

| Elemento | Prototipo | Implementación | Decisión |
|---|---|---|---|
| Encabezado guinda | "DIRECCIÓN DE BIENESTAR UNIVERSITARIO · UNSCH", "Panel de Control Administrativo", periodo académico y "Sincronizar SGA" | Mismo encabezado con degradado e índice de secciones; sin periodo ni "Sincronizar SGA" | Excepción de la spec |
| KPIs, farmacia, reportes, penalidades | Presentes | Ausentes | Fuera de alcance: los añade la feature 004 (FR-028a) |
| Barra lateral | Conmutador de rol | "Rol activo" de solo lectura | Excepción de la spec |
| Título, buscador y botón | "Buscar por DNI, Código o Apellido...", "Nuevo Usuario" | Igual | Coincide |
| Pestañas | Todos, Estudiantes, Médicos / Especialistas, Personal Bienestar | Todos, Estudiantes, Médicos, Administradores, con conteos es-PE ("14,892") | Excepción de la spec ("Administradores") |
| Columnas | Nombre Completo, DNI / Código UNSCH, Rol Asignado, Escuela / Especialidad, Estado, Acciones | Iguales | Coincide |
| Avatar | Foto o iniciales | Iniciales | Excepción de la spec (sin fotos, Ley 29733) |
| Estado | Chip con punto | Chip con punto y texto, más "Activación pendiente" | Coincide; el estado nunca depende solo del color |
| Acciones | 3 íconos | Hasta 5 íconos con nombre accesible y tooltip; sin acciones de estado en la fila propia | Ampliado por FR-029 a FR-032 |
| Paginación | "Mostrando 1 a 4 de 14,892 …", "Página 1 de 3,723" | Mismo formato, páginas de 10 | Coincide |

### Diferencias corregidas durante la revisión

- Los botones de acción se partían en tres líneas en escritorio: ahora van en una sola fila.
- "Nuevo Usuario" se partía en dos líneas: ahora no se corta.

## T106 — Accesibilidad (WCAG 2.1 AA)

| Comprobación | Resultado |
|---|---|
| `lang="es-PE"` en `index.html` | Cumple |
| Enlace "Saltar al contenido" en la estructura protegida | Cumple |
| Foco visible (`:focus-visible`, anillo guinda; blanco sobre guinda) | Cumple |
| Labels visibles y errores asociados (`aria-describedby`, `aria-invalid`) | Cumple. El buscador de usuarios tiene label oculto visualmente, como el prototipo |
| Diálogos: foco atrapado, `Esc`, foco devuelto | Cumple (prueba `StatusChangeDialog.test.tsx`) |
| Pestañas con el patrón ARIA | Cumple (prueba `ProfilePage.test.tsx`) |
| Ítems "Próximamente": `aria-disabled`, no son enlaces | Cumple (prueba `Sidebar.test.tsx`) |
| Contraste `#5D0104` / `#F7E8EB` | 12,03:1, cumple |
| Contraste `#B00000` / `#FFFFFF` | 7,38:1, cumple |
| Contraste "Próximamente" (blanco 80 % sobre `#5D0104`) | > 10:1, cumple |
| Contraste éxito `#1E8E4E` / `#DDF5E6` | 3,63:1, **no cumplía** → token `exito-texto` a `#17703D` (5,34:1) |
| Contraste advertencia `#9A6B00` / `#FFF4D6` | 4,28:1, **no cumplía** → token `advertencia-texto` a `#805900` (5,73:1) |
| Texto secundario `#5F5A5A` sobre superficie, sutil y fondo | 6,78, 6,15 y 5,83:1, cumple |

Ambos ajustes se hicieron solo en `src/react-app/styles/tokens.css`. Los valores de
`diseno-ui.md` son aproximados ("≈").

## T107 — Adaptabilidad (375, 768, 1024 y 1440 px)

| Pantalla | 375 | 768 | 1024 | 1440 |
|---|---|---|---|---|
| `/login` | Una columna, sin desborde | Sin desborde | Sin desborde | Dos columnas |
| `/recuperar`, `/activar` | Sin desborde | Sin desborde | Sin desborde | Sin desborde |
| `/inicio`, `/perfil` | Barra lateral colapsada, sin desborde | Sin desborde | Sin desborde | Sin desborde |
| `/admin` | Usuarios como tarjetas apiladas, sin desborde | Sin desborde | Sin desborde; la tabla se desplaza dentro de su tarjeta | Sin desborde |

### Corregido

- **1024 px**: la página desbordaba 11 px. La barra lateral mide ahora 16 rem en `lg` y 22,5 rem desde `xl`. La cabecera de la sección de usuarios pasa a fila desde `xl`. El nombre del usuario en la barra superior se muestra desde `xl`.
- **375 px**: las tarjetas de usuarios recortaban el contenido. La tabla y su cuerpo usan `display: block` en móvil y cada celda puede encogerse.
