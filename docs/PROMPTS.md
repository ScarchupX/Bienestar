# Guía de prompts SDD — Sistema de Citas de Bienestar Universitario UNSCH

**Curso:** Construcción y Evolución de Software (IS-388) · **Método:** Spec-Driven Development con GitHub Spec Kit · **Stack:** Cloudflare (Workers + D1) · **Código:** GitHub

## Cómo usar esta guía
- Roles: ustedes son **analistas**; el agente de VS Code (GitHub Copilot Chat en modo *Agent*, o la extensión de Claude Code) es el **desarrollador**. Ustedes escriben los prompts, revisan cada artefacto y aprueban antes de avanzar.
- Copien cada bloque **tal cual** en el chat del agente. Los bloques `bash` van en la terminal.
- Regla de oro: **no pasen a la siguiente fase sin revisar el archivo generado** (`spec.md`, `plan.md`, `tasks.md`). Si algo está mal, corríjanlo con un prompt de ajuste antes de seguir.
- Tomen captura de cada fase: son la evidencia del informe.

## Flujo general
```
Fase 0  Preparación (repo, Spec Kit, contexto)
Fase 1  /speckit.constitution          (una vez para todo el proyecto)
Fase 2  Por cada feature (001 → 004):
        /speckit.specify → /speckit.clarify → /speckit.checklist → /speckit.plan
        → /speckit.tasks → /speckit.analyze → /speckit.implement → PR → merge
Fase 3  Despliegue continuo en Cloudflare (GitHub Actions)
Fase 4  Informe del trabajo integrador
```

### Features (cada una genera su rama y su carpeta `specs/00X-…`)
| Feature | Contenido | CU |
|---|---|---|
| 001 Base, acceso y usuarios | Login, sesión, roles, layout institucional, perfil, administración de usuarios, datos semilla | CU-01, 02, 03 |
| 002 Horarios y citas | Horarios médicos, consulta de disponibilidad, reserva en 3 pasos, cancelar, reprogramar, mis citas, dashboard del estudiante | CU-04, 05, 06, 07, 08, 15 |
| 003 Atención clínica | Agenda del médico, asistencia/inasistencia, ficha de atención, historial clínico, recetas digitales | CU-09, 12, 13, 14, 17 |
| 004 Gestión DBU | Penalidades, notificaciones, farmacia, reportes, panel administrativo | CU-10, 11, 16, 18 |

---

## FASE 0 — Preparación

### 0.1 Requisitos en la PC
Node.js 20 LTS o superior, Git, Python 3.11+, `uv`, VS Code con GitHub Copilot (o Claude Code), cuenta de GitHub y cuenta gratuita de Cloudflare.

```bash
# Instalar uv (si no lo tienen)
# Windows (PowerShell):  powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
# Linux/macOS:           curl -LsSf https://astral.sh/uv/install.sh | sh

# Instalar la CLI de Spec Kit
uv tool install specify-cli --from git+https://github.com/github/spec-kit.git

# Crear el proyecto (agente: Copilot). En Windows agreguen: --script ps
specify init bienestar-unsch --integration copilot
#   Si su versión es antigua y no reconoce --integration, usen: --ai copilot
#   Si usan Claude Code: --integration claude
cd bienestar-unsch
specify check
code .
```

### 0.2 Copiar el contexto al repositorio
Copien la carpeta `docs/` de este kit dentro de `bienestar-unsch/` para que quede:
```
bienestar-unsch/
├─ .specify/            (creado por Spec Kit)
├─ .github/             (comandos /speckit.* del agente)
└─ docs/
   ├─ PROMPTS.md        (esta guía)
   └─ contexto/
      ├─ requisitos.md  (RF, RNF, CU, reglas de negocio, dominio)
      ├─ diseno-ui.md   (paleta, tipografía, componentes)
      └─ ui/*.png       (7 pantallas de Stitch + modelo de dominio)
```

### 0.3 Publicar en GitHub
```bash
git add .
git commit -m "chore: inicializa Spec Kit y contexto del proyecto"
gh repo create bienestar-unsch --public --source=. --push
#  (o créenlo en github.com y hagan: git remote add origin <url> && git push -u origin main)
```
Agreguen a los integrantes del equipo como colaboradores y al docente si lo pide.

---

## FASE 1 — Constitución (una sola vez)

```text
/speckit.constitution
Crea la constitución del proyecto "Sistema Web de Gestión de Citas de Bienestar Universitario UNSCH" (curso IS-388, UNSCH). Antes de escribir, lee docs/contexto/requisitos.md y docs/contexto/diseno-ui.md.

Principios no negociables:
1. Spec-Driven: ningún código sin spec, plan y tasks aprobados; cada tarea referencia su RF/CU (p. ej. "RF07 / CU-05") para mantener trazabilidad con el diseño del curso IS-387.
2. Idioma: interfaz, mensajes al usuario, specs y documentación en español (Perú). Código, nombres de variables y commits en inglés técnico; los nombres de dominio pueden seguir el modelo (Cita, HorarioAtencion, Penalidad…).
3. Plataforma Cloudflare únicamente: una sola aplicación desplegada como Cloudflare Worker con Static Assets (frontend SPA + API en el mismo Worker), base de datos Cloudflare D1, tareas programadas con Cron Triggers. Debe funcionar en el plan gratuito de Workers; cualquier servicio de pago (p. ej. envío de correo) va detrás de una interfaz con un modo simulado.
4. Seguridad y privacidad (Ley 29733 de Protección de Datos Personales): contraseñas con hash PBKDF2 (Web Crypto) y sal; sesión en cookie HttpOnly, Secure, SameSite=Lax; autorización por rol verificada en el servidor en cada endpoint; un estudiante solo ve sus propios datos clínicos; secretos solo con `wrangler secret`, nunca en el repositorio; los datos de demostración son ficticios.
5. Integridad de datos: reglas de negocio en el servidor, no solo en la interfaz; restricciones en la base de datos (claves foráneas, índices únicos) para impedir doble reserva; fechas guardadas en UTC y mostradas en America/Lima.
6. Fidelidad visual: la UI sigue los prototipos de Google Stitch (docs/contexto/ui) y los tokens de docs/contexto/diseno-ui.md; colores solo mediante tokens; responsive de 375 px a 1440 px; accesibilidad WCAG 2.1 AA (contraste, foco visible, navegación con teclado, labels en todos los inputs).
7. Calidad: TypeScript en modo estricto; validación de entradas con esquemas compartidos entre frontend y API; pruebas automatizadas para cada regla de negocio y endpoint; lint y typecheck sin errores antes de cada merge.
8. Simplicidad: preferir pocas dependencias y bien conocidas; nada de microservicios ni infraestructura fuera de Cloudflare; YAGNI.
9. Flujo Git: una rama por feature creada por Spec Kit, Pull Request hacia main con descripción y checklist; Conventional Commits; main siempre desplegable; el despliegue a producción ocurre automáticamente al hacer merge en main.

Incluye una sección de gobernanza: cómo se modifica la constitución (versionado semántico, fecha y motivo) y que /speckit.analyze debe marcar como CRÍTICA cualquier violación.
```

**Revisión del analista:** abrir `.specify/memory/constitution.md` y confirmar que los 9 principios están y que no inventó tecnologías fuera de Cloudflare. Commit: `docs: constitución del proyecto`.

---

## FASE 2 — Features

> Para cada feature: ejecuten los prompts en orden. Al terminar `/speckit.implement`, prueben en local, hagan commit, abran PR, revisen y hagan merge a `main`.

### FEATURE 001 — Base, acceso y administración de usuarios

#### 001-a Especificar
```text
/speckit.specify
Feature 001: Base del sistema, acceso y administración de usuarios del "Sistema Web de Gestión de Citas de Bienestar Universitario UNSCH". Fuente de verdad: docs/contexto/requisitos.md (secciones 3, 4, 6 y 9) y las pantallas docs/contexto/ui/07-login.png y 05-panel-admin-farmacia.png (sección "Gestión de Usuarios, Roles y Permisos").

Qué y por qué: la Dirección de Bienestar Universitario necesita que estudiantes, médicos y administradores accedan con su cuenta institucional y vean solo lo que su rol permite, para luego poder gestionar citas y atención clínica.

Alcance:
- CU-01 Acceder al sistema (RF02, RF05): inicio de sesión con correo @unsch.edu.pe y contraseña; mensajes de error exactos del caso de uso ("Correo electrónico o contraseña incorrectos"; cuenta suspendida o sin rol); cierre de sesión seguro; redirección al panel según rol; bloqueo temporal tras 5 intentos fallidos.
- CU-02 Gestionar perfil (RF04, RF06): pestañas Información Personal, Seguridad (cambio de contraseña) y Notificaciones (preferencias); validaciones de formato; recuperación de contraseña por enlace de un solo uso con expiración.
- CU-03 Administrar usuarios y permisos (RF01, RF03): tabla de usuarios con pestañas por rol y conteos, búsqueda por DNI/código/apellido, crear/editar en modal, activar/suspender/desactivar con confirmación, "Usuario no encontrado" cuando no hay resultados, paginación.
- Estructura común de la aplicación: barra lateral institucional con menú filtrado por rol, barra superior con migas de pan, campana de notificaciones y usuario, según docs/contexto/diseno-ui.md.
- Datos de demostración: 1 administrador, 4 médicos (uno por especialidad con cita), 10 estudiantes, las 5 especialidades de la sección 8; en la pantalla de login, un panel "Accesos de prueba" que autocompleta credenciales demo (visible solo cuando el entorno es demo).

Escribe historias de usuario priorizadas (P1, P2, P3) con criterios de aceptación en formato Dado/Cuando/Entonces, requisitos funcionales trazados a RF/CU, entidades clave (Usuario, Estudiante, Medico, Administrador, Especialidad, Sesion) y criterios de éxito medibles. No incluyas detalles de tecnología en la spec.
```

#### 001-b Clarificar
```text
/speckit.clarify
Revisa la spec de la feature 001 y pregunta solo lo que bloquee el diseño. Respuestas ya decididas por los analistas:
- El registro público NO existe: solo el administrador crea usuarios (los estudiantes reales vendrían del SGA, fuera de alcance).
- Un usuario tiene exactamente un rol.
- La sesión dura 8 horas de inactividad máxima; "cerrar sesión" invalida la sesión en el servidor.
- Bloqueo tras 5 intentos fallidos durante 15 minutos.
- El enlace de recuperación expira en 30 minutos y es de un solo uso; si el envío de correo no está configurado, el enlace se registra en la bandeja simulada visible para el administrador.
- Desactivar a un usuario es borrado lógico; nunca se borran datos clínicos.
- El conmutador "Rol activo" del prototipo no se implementa: el rol viene de la sesión.
Registra estas decisiones en la sección Clarifications de la spec.
```

#### 001-c Checklist de calidad de requisitos
```text
/speckit.checklist
Genera un checklist de calidad de requisitos para la feature 001 enfocado en seguridad (autenticación, autorización por rol, privacidad de datos personales), accesibilidad y fidelidad con los prototipos. Marca cualquier requisito ambiguo o no medible.
```

#### 001-d Planificar (aquí se define el stack — solo en la feature 001)
```text
/speckit.plan
Stack técnico obligatorio (respeta la constitución):
- Una sola aplicación en Cloudflare Workers con Static Assets, creada a partir de la plantilla oficial "vite-react-template" (React + Vite + Hono) con el Cloudflare Vite plugin. Configuración en wrangler.jsonc con compatibility_date reciente, "assets.not_found_handling": "single-page-application" y las rutas /api/* atendidas primero por el Worker.
- Frontend: React 19 + TypeScript estricto + React Router + Tailwind CSS con los tokens de docs/contexto/diseno-ui.md + íconos Lucide + TanStack Query para llamadas a la API. Fuentes: Source Serif 4 (títulos) y Source Sans 3 (texto).
- Backend: Hono en src/worker, rutas /api/v1/..., validación con Zod (esquemas compartidos en src/shared), manejo de errores uniforme { error: { code, message } } con mensajes en español.
- Datos: Cloudflare D1 (binding DB) con Drizzle ORM; migraciones SQL versionadas en /migrations aplicadas con `wrangler d1 migrations apply`; seed en un archivo SQL separado para local y demo.
- Autenticación propia: hash PBKDF2-SHA256 (Web Crypto, ≥100 000 iteraciones, sal por usuario), tabla de sesiones en D1 con token aleatorio guardado como hash, cookie HttpOnly/Secure/SameSite=Lax, middleware de autorización por rol en Hono.
- Variables: APP_ENV ("local" | "demo" | "production"), DEMO_MODE; secretos con `wrangler secret put`; .dev.vars en .gitignore.
- Pruebas: Vitest con @cloudflare/vitest-pool-workers para la API (incluye D1 local) y Testing Library para componentes clave.
- Calidad: ESLint + Prettier, script `npm run check` (lint + typecheck + test).
Genera research.md, data-model.md (alineado al modelo de dominio de docs/contexto/requisitos.md sección 9), contracts/ (endpoints de auth, perfil y usuarios en formato OpenAPI) y quickstart.md con los comandos para correr en local.
```

#### 001-e Tareas
```text
/speckit.tasks
Genera tasks.md para la feature 001 agrupado por historia de usuario, con el prefijo de RF/CU en cada tarea, marcando [P] las tareas paralelizables y escribiendo primero las pruebas de cada endpoint (TDD). Incluye al inicio las tareas de andamiaje del proyecto (plantilla, wrangler.jsonc, D1 local, Tailwind con tokens, layout base) y al final una tarea de verificación visual contra 07-login.png y 05-panel-admin-farmacia.png.
```

#### 001-f Analizar consistencia
```text
/speckit.analyze
Verifica consistencia entre constitution.md, spec.md, plan.md y tasks.md de la feature 001. Reporta: requisitos sin tarea, tareas sin requisito, violaciones de la constitución, terminología inconsistente y RF/CU mal numerados respecto a docs/contexto/requisitos.md. No modifiques archivos; dame la tabla de hallazgos con severidad y la corrección sugerida.
```
Si hay hallazgos CRÍTICOS o ALTOS:
```text
Aplica las correcciones sugeridas a los hallazgos CRÍTICOS y ALTOS en spec.md, plan.md y tasks.md, y vuelve a ejecutar el análisis.
```

#### 001-g Implementar
```text
/speckit.implement
Implementa la feature 001 siguiendo tasks.md en orden, marcando cada tarea como completada. Después de cada fase ejecuta `npm run check` y corrige los errores antes de continuar. Al terminar: crea la base D1 local, aplica migraciones y seed, levanta `npm run dev` y dime las URL y credenciales demo para probar los tres roles.
```

**Prueba del analista (local):** iniciar sesión con cada rol, probar contraseña incorrecta, suspender un usuario y verificar que ya no ingresa, comparar visualmente con `07-login.png`.

```bash
git add . && git commit -m "feat(001): acceso, roles, perfil y administración de usuarios"
git push -u origin HEAD
gh pr create --fill --base main
```

---

### FEATURE 002 — Horarios y citas

#### 002-a Especificar
```text
/speckit.specify
Feature 002: Horarios de atención y gestión de citas médicas del estudiante. Fuente: docs/contexto/requisitos.md (secciones 6, 7 y 8) y las pantallas docs/contexto/ui/01-horarios-reserva.png, 02-mis-citas.png y 03-dashboard-estudiante.png.

Qué y por qué: los estudiantes pierden tiempo yendo a la oficina y se generan citas duplicadas o con cruces; necesitan ver la disponibilidad real y reservar, cancelar o reprogramar en línea, y la DBU necesita administrar la agenda de cada médico.

Alcance:
- CU-15 Gestionar horarios de atención (RF21, administrador): definir para cada médico los días, turnos (mañana/tarde) y rango horario; el sistema genera bloques de 30 minutos (RN01) y valida cruces; bloquear/cerrar bloques puntuales (feriados, ausencias).
- CU-04 Consultar horarios disponibles (RF08): tarjetas resumen Disponibles/Ocupados del mes, calendario semanal con cupos libres por día, cuadrícula de bloques con leyenda Disponible/Seleccionado/Ocupado/No disponible; mensaje "No hay horarios disponibles" si no hay programación.
- CU-05 Agendar cita (RF07): asistente de 3 pasos (Especialidad & Médico → Fecha & Horario → Confirmación & Ticket), panel "Resumen de cita", motivo de consulta opcional, aceptación obligatoria del reglamento, código de cita (p. ej. C-2026-00123), ticket imprimible; si el bloque fue tomado por otra persona en ese momento, impedir la reserva y avisar (RN08); conservar lo elegido al retroceder.
- CU-06 Cancelar cita (RF09): motivo obligatorio; con menos de 24 h advertir que es cancelación tardía (RN02); el bloque vuelve a quedar libre.
- CU-07 Reprogramar cita (RF10): elegir nuevo bloque disponible; mismas reglas de anticipación.
- CU-08 Historial de citas (RF12): pantalla "Mis Citas Médicas" con KPIs (Total, Próxima activa, Atenciones del año, Faltas/Sanciones), pestañas con conteo (Todas, Programadas, Atendidas, Canceladas), búsqueda por médico o especialidad, tarjetas de cita y panel "Reglamento de Bienestar".
- Dashboard del estudiante: bienvenida, KPIs, cita vigente, acciones rápidas, especialidades disponibles con horarios, normativa de cancelación.
- Un estudiante suspendido por penalidad activa no puede reservar y ve el motivo y la fecha de fin (la gestión de penalidades se construye en la feature 004; aquí solo se respeta el bloqueo).
- El Tópico de Urgencias se muestra como información (24 h, sin cita), no se reserva.

Historias priorizadas con criterios Dado/Cuando/Entonces, trazadas a RF/CU/RN. Sin detalles de tecnología.
```

#### 002-b Clarificar
```text
/speckit.clarify
Respuestas ya decididas por los analistas (regístralas en Clarifications):
- Bloques de 30 minutos; la tolerancia de llegada es 10 minutos.
- Reservas con al menos 1 hora y como máximo 14 días de anticipación.
- Un estudiante puede tener como máximo 1 cita programada por especialidad y nunca dos citas que se crucen.
- Cancelar o reprogramar con menos de 24 h está permitido pero se registra como "cancelación tardía" (cuenta para estadísticas, no genera suspensión por sí sola).
- Límite de 2 cancelaciones por ciclo académico; al superar el límite se pide confirmación y se registra para el admin (no bloquea).
- Reprogramar mantiene el mismo código de cita y guarda el historial del cambio.
- Si el admin cierra un bloque que ya tenía cita, la cita pasa a "Reprogramación requerida" y se notifica al estudiante.
- Zona horaria America/Lima para todo cálculo de anticipación.
```

#### 002-c a 002-g
```text
/speckit.checklist
Checklist de calidad de requisitos para la feature 002 enfocado en reglas de negocio de citas (anticipación, cruces, concurrencia en la reserva), casos límite de fechas y horas, y experiencia del asistente de 3 pasos.
```
```text
/speckit.plan
Mantén el stack y la arquitectura definidos en la feature 001 (ver specs/001-*/plan.md); no agregues dependencias nuevas salvo justificación. Puntos específicos:
- Modelo: Especialidad, HorarioAtencion (plantilla semanal por médico) y BloqueHorario (instancia de 30 min con estado), Cita (estado: programada, atendida, cancelada, inasistencia, reprogramacion_requerida), HistorialCambioCita.
- Concurrencia: índice único parcial en D1 que permita solo una cita activa por bloque; la reserva se hace en una sola operación por lotes (batch) y si viola el índice se responde 409 con mensaje en español.
- Generación de bloques: al guardar la plantilla del médico se generan los bloques de las próximas 4 semanas; un Cron Trigger diario extiende la ventana.
- Todas las fechas en UTC en la base; utilitario único de conversión a America/Lima con pruebas.
- Contratos OpenAPI para horarios, disponibilidad y citas.
```
```text
/speckit.tasks
Genera tasks.md de la feature 002 por historia de usuario, con prefijo RF/CU/RN, pruebas primero, [P] en paralelizables, e incluye pruebas específicas de: doble reserva simultánea, cruce de citas, anticipación de 24 h en America/Lima y estudiante suspendido. Termina con verificación visual contra 01-horarios-reserva.png, 02-mis-citas.png y 03-dashboard-estudiante.png.
```
```text
/speckit.analyze
Analiza la consistencia de la feature 002 con la constitución y con la feature 001 ya implementada (modelos, rutas y componentes reutilizables). Reporta hallazgos con severidad sin modificar archivos.
```
```text
/speckit.implement
Implementa la feature 002 según tasks.md. Reutiliza el layout, componentes y middleware de la feature 001. Ejecuta `npm run check` al cierre de cada fase. Al final, actualiza el seed con horarios y citas de ejemplo (pasadas atendidas, canceladas y una futura programada) y dime cómo probar el flujo completo de reserva, cancelación y reprogramación.
```

**Prueba del analista:** abrir dos navegadores con dos estudiantes e intentar reservar el mismo bloque a la vez; solo uno debe lograrlo.

---

### FEATURE 003 — Atención clínica, historial y recetas

#### 003-a Especificar
```text
/speckit.specify
Feature 003: Atención médica, historial clínico y recetas digitales. Fuente: docs/contexto/requisitos.md (CU-09, CU-12, CU-13, CU-14, CU-17 y modelo de dominio) y las pantallas docs/contexto/ui/06-portal-medico.png y 04-historial-clinico-recetas.png.

Qué y por qué: el médico necesita ver su agenda, registrar cada atención de forma estructurada y consultar los antecedentes del estudiante; el estudiante necesita ver su historial y sus recetas sin papeles.

Alcance:
- CU-09 Gestionar citas asignadas (RF11): agenda del médico por día y semana, lista "Pacientes en espera", marcar asistencia o inasistencia (la inasistencia solo puede marcarse pasados 10 minutos de la hora de inicio, RN06).
- CU-12 Registrar atención (RF16, RF17): ficha con secciones numeradas 1 Datos del estudiante y constantes vitales (triaje), 2 Motivo de consulta y síntomas (anamnesis), 3 Examen físico, 4 Diagnóstico con búsqueda CIE-10 (principal y secundario, tipo presuntivo/definitivo), 5 Tratamiento y receta, 6 Observaciones, recomendaciones y descanso médico (24 h opcional). Validación de obligatorios con el mensaje "Faltan completar síntomas u observaciones". Autoguardado de borrador. Al guardar: la cita pasa a "Atendida" y el paciente sale de la lista.
- CU-13 Consultar historial clínico (RF19): búsqueda de estudiante (médico), tarjeta del paciente con N° de historia (HC-AAAA-NNNN), grupo sanguíneo, alergias, riesgo clínico, vacunación; atenciones anteriores en acordeón; el estudiante ve solo su propio historial.
- CU-14 Actualizar historial clínico (RF18, RF20): el historial se actualiza automáticamente con cada consulta guardada; el médico puede editar antecedentes con registro de auditoría (quién y cuándo).
- CU-17 Emitir receta digital (RF23): ítems con medicamento del catálogo de farmacia, dosis, frecuencia, duración y cantidad; receta con código y vista imprimible; pestaña "Recetas y Farmacia" para el estudiante.
- Una consulta guardada no se borra; las correcciones generan una adenda.

Historias priorizadas con criterios Dado/Cuando/Entonces, trazadas a RF/CU. Sin detalles de tecnología.
```

#### 003-b a 003-g
```text
/speckit.clarify
Respuestas ya decididas por los analistas:
- Catálogo CIE-10: subconjunto semilla de unos 60 códigos frecuentes en atención universitaria (búsqueda por código o descripción); no se integra un servicio externo.
- La receta descuenta stock de farmacia solo cuando el administrador registra la dispensación (feature 004); aquí solo se valida que el medicamento exista y se avisa si está por debajo del stock mínimo.
- Solo el médico que atendió puede agregar adendas a esa consulta; el administrador no ve el detalle clínico, solo datos estadísticos.
- El descanso médico genera un documento imprimible; no se envía a la facultad automáticamente.
- Los datos clínicos del seed son ficticios.
```
```text
/speckit.checklist
Checklist de calidad de requisitos de la feature 003 enfocado en privacidad de datos clínicos (quién puede ver qué), completitud de la ficha de atención, auditoría y trazabilidad consulta–historial–receta.
```
```text
/speckit.plan
Mantén el stack y la arquitectura de las features 001 y 002. Modelo: Consulta, SignosVitales, Diagnostico (con CodigoCie10), Tratamiento, Receta, DetalleReceta, HistorialClinico, Antecedente, AuditoriaClinica. La consulta y su actualización del historial se guardan en una sola operación por lotes en D1. Autorización por recurso: médico (sus citas y pacientes atendidos o en espera), estudiante (solo lo propio). Vista imprimible de receta y descanso médico con CSS de impresión (sin librerías de PDF). Contratos OpenAPI de agenda, consultas, historial y recetas.
```
```text
/speckit.tasks
Genera tasks.md de la feature 003 por historia, pruebas primero, con pruebas de autorización (un estudiante no puede leer el historial de otro; un médico no puede editar consultas ajenas) y la verificación visual contra 06-portal-medico.png y 04-historial-clinico-recetas.png.
```
```text
/speckit.analyze
Analiza la consistencia de la feature 003 con la constitución y con las features 001 y 002. Reporta hallazgos con severidad sin modificar archivos.
```
```text
/speckit.implement
Implementa la feature 003 según tasks.md, ejecutando `npm run check` al cierre de cada fase. Al final, amplía el seed con historiales y recetas ficticias y dime cómo probar el flujo médico completo: paciente en espera → atención → receta → historial visible para el estudiante.
```

**Prueba del analista:** con el usuario de un estudiante, intentar abrir la URL del historial de otro estudiante; debe responder acceso denegado.

---

### FEATURE 004 — Penalidades, notificaciones, farmacia y reportes

#### 004-a Especificar
```text
/speckit.specify
Feature 004: Gestión administrativa de la DBU: penalidades por inasistencia, notificaciones, farmacia y reportes. Fuente: docs/contexto/requisitos.md (CU-10, CU-11, CU-16, CU-18, RN03–RN05, RN09, RN12) y la pantalla docs/contexto/ui/05-panel-admin-farmacia.png.

Qué y por qué: la DBU necesita reducir las inasistencias, recordar las citas a tiempo, controlar el inventario de medicamentos y presentar reportes al Vicerrectorado.

Alcance:
- Panel de control administrativo: KPIs (población estudiantil, cuerpo médico activo, demanda del día, alertas de farmacia).
- CU-10 Gestionar penalidades (RF14, RF15): al acumular 2 inasistencias injustificadas el sistema crea automáticamente una penalidad que suspende la reserva por 30 días; pantalla con tarjetas Total/Activas/Cumplidas/Revocadas, filtros por estado y tipo, tarjetas con estudiante, cita, motivo, días y fechas; "Revocar penalidad" con modal de confirmación y motivo (justificación documentada, RN09); las penalidades vencidas pasan a "Cumplida" automáticamente.
- CU-11 Notificaciones (RF13): notificación al reservar, cancelar y reprogramar, recordatorio 24 h antes y aviso de penalidad; se muestran en la campana de la app (bandeja con leídas/no leídas) y se envían por correo cuando el envío está habilitado; si el correo falla o el usuario no tiene correo válido, se registra el error y se alerta al administrador.
- CU-18 Farmacia (RF24): catálogo de medicamentos con presentación, lote, stock, stock mínimo y fecha de vencimiento; alertas de stock mínimo y de vencimiento en menos de 90 días; registrar ingreso de lotes y dispensación de recetas (descuenta stock); kardex de movimientos.
- CU-16 Reportes (RF22): citas por periodo, especialidad, médico y estado; inasistencias y sanciones; consumo de medicamentos; vista en pantalla con gráficos simples y exportación CSV; versión imprimible.

Historias priorizadas con criterios Dado/Cuando/Entonces, trazadas a RF/CU/RN. Sin detalles de tecnología.
```

#### 004-b a 004-g
```text
/speckit.clarify
Respuestas ya decididas por los analistas:
- Suspensión de 30 días calendario (el "15 días" de un prototipo es un error de maqueta).
- Las inasistencias cuentan dentro del ciclo académico vigente; una inasistencia justificada no cuenta.
- La revocación exige motivo y queda auditada.
- Correo: si no hay servicio de correo configurado, las notificaciones quedan en una bandeja de salida simulada visible para el administrador; la notificación interna en la app siempre se crea.
- Reportes: el administrador solo ve datos agregados, nunca el detalle clínico.
- La dispensación puede ser parcial si no hay stock suficiente; se registra lo pendiente.
```
```text
/speckit.checklist
Checklist de calidad de requisitos de la feature 004 enfocado en procesos automáticos (cuándo se ejecutan y qué pasa si fallan), exactitud de los reportes, reglas de penalidad e inventario.
```
```text
/speckit.plan
Mantén el stack y la arquitectura de las features anteriores. Puntos específicos:
- Cron Triggers en wrangler.jsonc: cada 15 minutos (recordatorios de citas en las próximas 24 h y marcado de citas vencidas sin atención como "pendiente de confirmar inasistencia"); diario a las 05:00 UTC (00:00 Lima) para vencer penalidades y extender bloques. El manejador `scheduled` debe ser idempotente (no enviar dos veces el mismo recordatorio).
- Notificaciones con un puerto `EmailSender` y dos adaptadores: `ConsoleOutboxSender` (por defecto, guarda en la tabla notificacion_salida) y `CloudflareEmailSender` (binding send_email de Cloudflare Email Service, que requiere plan Workers Paid y un dominio verificado; se activa solo si EMAIL_ENABLED=true).
- Reportes: consultas SQL agregadas en D1, exportación CSV generada en el Worker y gráficos ligeros en el frontend (sin librerías pesadas).
- Modelo: Penalidad, Inasistencia, Notificacion, NotificacionSalida, Medicamento, LoteMedicamento, MovimientoInventario, Dispensacion.
```
```text
/speckit.tasks
Genera tasks.md de la feature 004 por historia, pruebas primero, incluyendo pruebas del manejador scheduled (idempotencia, creación automática de penalidad al llegar a 2 inasistencias, vencimiento a los 30 días) y verificación visual contra 05-panel-admin-farmacia.png.
```
```text
/speckit.analyze
Analiza la consistencia de la feature 004 con la constitución y con las features 001–003, y verifica que los 24 RF y los 18 CU de docs/contexto/requisitos.md quedaron cubiertos por alguna feature. Entrega la matriz RF → feature → tareas.
```
```text
/speckit.implement
Implementa la feature 004 según tasks.md, ejecutando `npm run check` al cierre de cada fase. Al final, explica cómo disparar manualmente los Cron Triggers en local para probar recordatorios y penalidades.
```

---

## FASE 3 — Despliegue en Cloudflare y CI/CD

### 3.1 Primer despliegue manual (una vez)
```bash
npx wrangler login
npx wrangler d1 create bienestar-unsch-db
#  → copiar el database_id en wrangler.jsonc (binding "DB")
npx wrangler d1 migrations apply bienestar-unsch-db --remote
npx wrangler d1 execute bienestar-unsch-db --remote --file=./seed/seed.sql
npx wrangler secret put SESSION_SECRET
npm run build && npx wrangler deploy
#  → URL pública: https://bienestar-unsch.<su-subdominio>.workers.dev
```
La ruta exacta del seed y los nombres de scripts los fija el `quickstart.md` que genera `/speckit.plan`; si difieren, manda el quickstart.

### 3.2 Prompt: pipeline de GitHub Actions
```text
Crea .github/workflows/ci.yml y .github/workflows/deploy.yml:
- ci.yml: en cada pull request hacia main ejecuta npm ci, lint, typecheck, pruebas y build.
- deploy.yml: en cada push a main ejecuta lo mismo y luego, con cloudflare/wrangler-action, aplica las migraciones D1 remotas y despliega el Worker. Usa los secretos de repositorio CLOUDFLARE_API_TOKEN y CLOUDFLARE_ACCOUNT_ID; no pongas valores reales en el repositorio.
Agrega al README la insignia de estado del workflow, la URL de producción y los pasos para crear el token de API en Cloudflare con la plantilla "Edit Cloudflare Workers" más el permiso de edición de D1.
```
En GitHub → *Settings → Secrets and variables → Actions*, creen `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`.
*(Alternativa sin Actions: en el panel de Cloudflare, Workers → su Worker → Settings → Builds → conectar el repositorio de GitHub.)*

### 3.3 Prompt: verificación de producción
```text
Escribe un script `npm run smoke` que, dada la URL de producción en la variable SMOKE_URL, verifique: la página de login responde 200, /api/v1/health responde OK con la versión, el login demo de cada rol funciona y un estudiante no puede acceder a /api/v1/admin/*. Ejecútalo contra producción y muéstrame el resultado.
```

---

## FASE 4 — Informe del trabajo integrador

### 4.1 Prompt: recopilar evidencia del proceso SDD
```text
Crea docs/informe/evidencias-sdd.md con: (1) la lista de features con su rama, PR y fechas tomadas del historial de git; (2) para cada feature, un resumen de spec.md (historias y criterios), las clarificaciones registradas, las decisiones de plan.md y el número de tareas completadas en tasks.md; (3) la matriz de trazabilidad RF → CU → feature → archivos principales → pruebas; (4) los hallazgos de /speckit.analyze y cómo se resolvieron; (5) el resultado de pruebas y cobertura. No inventes datos: si algo no está en el repositorio, márcalo como "PENDIENTE".
```

### 4.2 Prompt: borrador del informe
```text
Con base en docs/contexto/requisitos.md, .specify/memory/constitution.md, specs/*/ y docs/informe/evidencias-sdd.md, redacta docs/informe/informe.md en español, estilo académico, con citas APA 7, y esta estructura:
Carátula (UNSCH, Facultad de Ingeniería de Minas, Geología y Civil, Escuela Profesional de Ingeniería de Sistemas, curso Construcción y Evolución de Software IS-388, docente, integrantes, Ayacucho 2026);
1. Introducción; 2. Antecedentes (diseño en IS-387 y evolución en IS-388); 3. Problemática; 4. Objetivos general y específicos; 5. Marco teórico breve (Spec-Driven Development, GitHub Spec Kit, edge computing y Cloudflare Workers/D1);
6. Metodología SDD aplicada (constitución, specify, clarify, plan, tasks, analyze, implement) con la evidencia de cada fase;
7. Requisitos y trazabilidad (tablas RF, RNF, CU y matriz);
8. Arquitectura y diseño (diagrama de despliegue en Mermaid, modelo de datos, endpoints, decisiones técnicas y su justificación);
9. Implementación por feature (capturas: dejar marcadores [CAPTURA: …]);
10. Pruebas y calidad; 11. Despliegue y CI/CD (URL de producción, repositorio GitHub, pipeline);
12. Evolución del software respecto al diseño original (cambios, adiciones como recetas y farmacia, y por qué);
13. Conclusiones; 14. Recomendaciones y trabajo futuro; Referencias; Anexos.
```
Revisen que las referencias existan de verdad antes de entregar: el agente puede inventar citas. Luego pasen el Markdown a Word con el formato del curso.

---

## Anexo A — Prompts de corrección frecuentes
- **Se desvió del diseño:**
  `Compara la pantalla <ruta> con docs/contexto/ui/<archivo>.png y docs/contexto/diseno-ui.md. Lista las diferencias (colores, tipografía, espaciados, componentes faltantes) y corrígelas usando solo los tokens definidos.`
- **Inventó requisitos:**
  `Revisa spec.md contra docs/contexto/requisitos.md. Elimina todo requisito que no esté respaldado por un RF, CU o RN, o márcalo como [NECESITA ACLARACIÓN].`
- **Pruebas fallando:**
  `Ejecuta npm run check, muestra los errores agrupados por causa y corrígelos uno por uno sin desactivar pruebas ni reglas de lint.`
- **Cambio de requisito a mitad de camino:**
  `Hay un cambio de requisito: <describir>. Actualiza primero spec.md (Clarifications), luego plan.md y tasks.md, ejecuta /speckit.analyze y recién después modifica el código.`

## Anexo B — Decisiones del analista que deben confirmarse con el docente
1. Duración de la suspensión: 30 días (la pantalla de reserva dice 15; Mis Citas, Dashboard y Panel admin dicen 30).
6. Numeración de RF: la tabla 1.3 del IS-387 no coincide con la tabla 1.1; se usa la 1.1.
2. Límite de 2 cancelaciones por ciclo: ¿bloquea o solo se registra?
3. Envío real de correo: Cloudflare Email Service requiere plan Workers Paid y dominio propio; por defecto se usa bandeja simulada.
4. Alcance de farmacia y CIE-10 (ampliación respecto al diseño IS-387).
5. El "Pase digital QR" y "Sincronizar SGA" del prototipo quedan fuera de alcance.

## Anexo C — Checklist de entrega
- [ ] Repositorio público en GitHub con README, `specs/001…004`, `.specify/memory/constitution.md` e historial de PR.
- [ ] Aplicación desplegada en `*.workers.dev` y URL en el README.
- [ ] Pipeline de GitHub Actions en verde.
- [ ] Credenciales demo de los 3 roles documentadas.
- [ ] Informe con evidencias de cada fase SDD y matriz de trazabilidad.
