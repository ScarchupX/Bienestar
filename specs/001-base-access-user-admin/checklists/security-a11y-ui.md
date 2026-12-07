# Checklist de seguridad, accesibilidad y fidelidad visual: Base del sistema, acceso y administración de usuarios

**Propósito**: evaluar la calidad de los requisitos de la feature 001 (completitud, claridad,
consistencia y medibilidad) en seguridad (autenticación, autorización por rol, privacidad de datos
personales), accesibilidad y fidelidad con los prototipos, antes de `/speckit.plan`.
**Creado**: 2026-12-06
**Feature**: [spec.md](../spec.md) · Prototipos: `docs/contexto/ui/07-login.png`,
`docs/contexto/ui/05-panel-admin-farmacia.png` · Guía: `docs/contexto/diseno-ui.md`

**Nota**: este checklist lo genera el comando `/speckit-checklist` a partir del contexto y los
requisitos de la feature.
**Responsable de la revisión**: es un artefacto de revisión de la calidad de los requisitos y
pertenece al revisor. Marca un ítem `[x]` solo cuando el revisor determine que se cumple el
criterio de calidad del requisito.
**Significado de las marcas**: `[x]` significa que el criterio se revisó y se cumple en cuanto a
calidad de requisitos. No significa que la implementación esté terminada.

## Autenticación y sesión

- [X] CHK001 - ¿Se define la ventana de tiempo en la que se cuentan los "5 intentos fallidos consecutivos", o el contador solo se reinicia con un acceso correcto aunque pasen semanas entre intentos? [Ambigüedad, Spec §FR-004]
- [ ] CHK002 - ¿Se especifica cómo se informa el "tiempo restante" del bloqueo (unidad, redondeo, si se actualiza mientras se espera)? [Claridad, Spec §FR-004]
- [ ] CHK003 - ¿Se documenta cómo se evita que un tercero bloquee a propósito la cuenta de otra persona con 5 intentos fallidos (denegación de acceso intencional), o se acepta explícitamente ese riesgo? [Gap, Spec §FR-004]
- [X] CHK004 - ¿Se define un límite de solicitudes de recuperación de contraseña por cuenta o por intervalo, para evitar el abuso del envío de enlaces? [Gap, Spec §FR-021]
- [ ] CHK005 - ¿Define la spec una duración máxima absoluta de la sesión, además de la caducidad por 8 horas de inactividad? [Gap, Spec §FR-007]
- [X] CHK006 - ¿Se especifica si un usuario puede tener varias sesiones simultáneas (en distintos dispositivos)? Hoy solo se deduce de "cerrar sus demás sesiones" en FR-017. [Gap, Spec §FR-017]
- [ ] CHK007 - ¿Se exige que se emita una sesión nueva al autenticarse y al cambiar o restablecer la contraseña, sin reutilizar identificadores de sesión previos? [Gap, Spec §FR-006]
- [ ] CHK008 - ¿Se restringe el "regreso a la página solicitada" tras autenticarse a páginas internas del propio sistema, para evitar redirecciones a sitios externos? [Gap, Spec §FR-005]
- [ ] CHK009 - ¿Es suficiente y completa la política de contraseñas (longitud máxima, contraseñas comunes o que contengan el correo o el DNI) y se aplica por igual a la activación, el restablecimiento y el cambio? [Claridad, Spec §FR-018]
- [ ] CHK010 - ¿Es medible el requisito de que el mensaje "y el tiempo de respuesta" sean iguales para correos registrados y no registrados? Falta definir la tolerancia aceptable. [Medibilidad, Casos límite]
- [X] CHK011 - ¿Se especifica qué ocurre con la contraseña y las sesiones al reactivar una cuenta Inactiva: conserva su contraseña anterior o requiere un nuevo enlace de activación? [Gap, Spec §FR-030]
- [ ] CHK012 - ¿Se define el efecto de que el administrador cambie el correo institucional de un usuario (identidad de acceso) sobre sus sesiones, enlaces pendientes y notificación al usuario? [Gap, Spec §FR-029]

## Autorización por rol

- [ ] CHK013 - ¿Existe una matriz de permisos explícita (rol × operación) para todas las operaciones de la feature: perfil, usuarios, bandeja de correo simulada e historial de eventos? FR-010 exige verificar "cada operación", pero no las enumera. [Completitud, Spec §FR-010]
- [ ] CHK014 - ¿Se especifica que las operaciones de "Mi Perfil" solo actúan sobre los datos del propio usuario autenticado, aunque se intente indicar otro usuario? [Gap, Spec §FR-016]
- [ ] CHK015 - ¿Se define si un administrador puede editar los datos, cambiar el estado o enviar enlaces a otros administradores, más allá de las restricciones de FR-031? [Claridad, Spec §FR-031]
- [X] CHK016 - ¿Es coherente el escenario "cuenta sin rol asignado" con FR-009 (cada usuario tiene exactamente un rol)? Si no puede ocurrir, ¿se elimina o se explica en qué caso aparece? [Conflicto, Spec §US1-5, §FR-009]
- [ ] CHK017 - ¿Se especifica qué ocurre con una sesión abierta si cambian los permisos o datos del usuario (p. ej. edición por el administrador) mientras navega? [Cobertura, Casos límite]
- [ ] CHK018 - ¿Están definidas las respuestas visibles al usuario cuando se le niega el acceso (mensaje, página destino) de forma consistente entre US1-8, US2-14 y SC-002? [Consistencia, Spec §FR-010]

## Privacidad y protección de datos personales (Ley 29733)

- [X] CHK019 - ¿Es compatible FR-027 ("el administrador NO DEBE conocer ni fijar esa contraseña") con la clarificación que permite al administrador usar los enlaces de la bandeja simulada? ¿Se reformula FR-027 para reflejar el riesgo aceptado y su control (auditoría)? [Conflicto, Spec §FR-027, §FR-023]
- [ ] CHK020 - ¿Define la spec el periodo de conservación de los eventos de seguridad y de los mensajes de la bandeja de correo simulada? [Gap, Spec §FR-034, §FR-023]
- [ ] CHK021 - ¿Está definido qué es un "detalle no sensible" en los eventos de seguridad (qué datos personales se pueden y no se pueden registrar)? [Ambigüedad, Spec §Entidades: EventoSeguridad]
- [ ] CHK022 - ¿Se especifica cómo se registra un intento fallido contra un correo no registrado (usuario afectado, dato guardado) sin almacenar datos innecesarios? [Gap, Spec §FR-034]
- [ ] CHK023 - ¿Exige la spec informar al titular de los datos (aviso de privacidad: finalidad, responsable, derechos) en el inicio de sesión o en el perfil, como pide la Ley 29733? [Gap]
- [ ] CHK024 - ¿Se documenta si los derechos del titular (acceso, rectificación, cancelación y oposición) quedan dentro o fuera del alcance de esta feature? [Gap, Supuestos]
- [ ] CHK025 - ¿Es demasiado amplio FR-033 ("ningún usuario ni dato DEBE eliminarse físicamente")? Abarcaría también sesiones caducadas y enlaces usados, en tensión con la minimización de datos. [Ambigüedad, Spec §FR-033]
- [X] CHK026 - ¿Se definen con precisión los entornos "demostración" y "producción", y en cuál corre la instancia publicada para el curso? De ello depende SC-010 y que el docente pueda probar los roles. [Ambigüedad, Spec §FR-008, §SC-010]
- [X] CHK027 - ¿Se especifica que las cuentas de demostración con credenciales conocidas no existan en producción? [Gap, Spec §FR-008, §FR-036]
- [X] CHK028 - ¿Se define qué datos personales del usuario (DNI, teléfono, correo) ve cada rol en la tabla de usuarios, la barra superior y el perfil, aplicando el principio de mínimo acceso? [Completitud, Spec §FR-028, §FR-013]

## Accesibilidad (WCAG 2.1 AA)

- [ ] CHK029 - ¿Cubren los requisitos de accesibilidad todas las pantallas e interacciones de la feature (tabla de usuarios, modales, diálogos de confirmación, panel de historial, menú lateral, campana), y no solo los tres flujos de SC-009? [Cobertura, Spec §SC-009]
- [ ] CHK030 - ¿Se especifica el comportamiento del foco al abrir y cerrar modales y diálogos (foco atrapado dentro y devuelto al control de origen)? [Gap, Spec §US2-5, §US2-8]
- [ ] CHK031 - ¿Se exige que los mensajes de error y de estado (credenciales incorrectas, bloqueo, guardado fallido) se anuncien a lectores de pantalla y estén asociados a su campo? [Gap, Spec §FR-002, §FR-020]
- [ ] CHK032 - ¿Se define un aviso previo a la caducidad de la sesión con opción de extenderla, o se justifica su ausencia frente al criterio 2.2.1 de WCAG (tiempo ajustable)? [Gap, Spec §FR-007]
- [ ] CHK033 - ¿Se especifica que los estados de usuario y los roles no se comuniquen solo por color (chips Activo, Suspendido, Inactivo, Activación pendiente)? [Gap, Spec §FR-028]
- [ ] CHK034 - ¿Están cuantificados los requisitos de contraste para las combinaciones que `diseno-ui.md` marca por verificar (texto `#5D0104` sobre `#F7E8EB`, enlace `#B00000`, ítems "Próximamente")? [Claridad, Spec §FR-011]
- [ ] CHK035 - ¿Se define el idioma de la página (es-PE), la presencia de un enlace para saltar al contenido y las regiones de navegación de la estructura común? [Gap, Spec §FR-013]
- [ ] CHK036 - ¿Es medible "sin errores de contraste ni de etiquetas según WCAG 2.1 AA": con qué método o herramienta y sobre qué pantallas se verifica? [Medibilidad, Spec §SC-009]
- [ ] CHK037 - ¿Es verificable "la tabla de usuarios sigue siendo legible" a 375 px? Falta definir si se muestra como tarjetas, con desplazamiento interno o con columnas ocultas. [Ambigüedad, Casos límite]

## Fidelidad con los prototipos

- [ ] CHK038 - ¿Enumera la spec los elementos de la pantalla de inicio de sesión que se conservan del prototipo: escudo, "Fundada en 1677 • Ayacucho, Perú", texto de ayuda del correo, botón mostrar u ocultar contraseña, panel "Portal Institucional de Salud", "Horario de Atención Presencial" y pie de conexión segura? [Completitud, Spec §US1]
- [ ] CHK039 - ¿Se especifica el control para mostrar u ocultar la contraseña que muestra el prototipo, incluido su nombre accesible? [Gap, 07-login.png]
- [ ] CHK040 - ¿Es consistente el texto del enlace de recuperación entre `requisitos.md` (CU-01: "¿Olvidaste tu contraseña?"), el prototipo y la spec ("¿Olvidó su contraseña institucional?")? [Consistencia, Spec §US3-1]
- [ ] CHK041 - ¿Se aclara cómo tratar el texto "Portal Institucional de Salud Estudiantil y Docente" del prototipo si los docentes no son un rol del sistema? [Conflicto, 07-login.png, Spec §FR-009]
- [X] CHK042 - ¿Se define dónde vive la gestión de usuarios: una página propia o una sección dentro de "Panel Administrativo", que en el prototipo también contiene KPIs, farmacia y reportes de la feature 004? [Ambigüedad, Spec §FR-011, §FR-028]
- [ ] CHK043 - ¿Se especifica qué acciones muestra cada fila según el estado y el rol del usuario? En el prototipo varían por fila: editar, llave, historial, candado, correo, calendario. [Claridad, Spec §FR-028, §FR-030]
- [ ] CHK044 - ¿Se define el formato de números en la paginación y los conteos (separador de miles es-PE, "Página X de Y") de forma consistente con el prototipo? [Claridad, Spec §US2-4]
- [ ] CHK045 - ¿Se especifica si la barra lateral conserva el bloque "Rol activo + ID" del prototipo (sin conmutador) o lo elimina por completo? [Ambigüedad, Spec §FR-012, §FR-013]
- [ ] CHK046 - ¿Se define a partir de qué ancho se colapsa la barra lateral y cómo se presenta el menú en móvil? [Gap, Casos límite, diseno-ui.md]
- [ ] CHK047 - ¿Existe un criterio de éxito medible para la fidelidad visual (qué elementos se comparan con cada prototipo y con qué tolerancia), como exige el principio VI de la constitución? [Medibilidad, Gap]
- [ ] CHK048 - ¿Tienen referencia visual las páginas de inicio de médico y administrador (FR-015), o se declara que no hay prototipo para ellas en esta feature? "Bienvenida y accesos directos" no basta para verificarlas. [Claridad, Spec §FR-015]

## Notas

- Marca los ítems `[x]` solo después de que la revisión confirme que se cumple el criterio de
  calidad del requisito.
- Deja sin marcar los ítems que aún requieran aclaración, corrección o evaluación del revisor.
- `/speckit-implement` lee el estado de las casillas como puerta de calidad y no debe modificarlas.
- `checklists/requirements.md` tiene su propio ciclo de vida, gestionado por `/speckit-specify` y
  `/speckit-clarify`.
- Ítems marcados como requisitos ambiguos o no medibles (lo pedido explícitamente): CHK001, CHK002,
  CHK010, CHK021, CHK025, CHK026, CHK036, CHK037, CHK042, CHK045, CHK047 y CHK048.
- Conflictos entre requisitos: CHK016 (cuenta sin rol vs. FR-009), CHK019 (FR-027 vs. bandeja
  simulada) y CHK041 (texto "Docente" del prototipo).
