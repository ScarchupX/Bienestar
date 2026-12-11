# Contexto del proyecto — Sistema Web de Gestión de Citas de Bienestar Universitario UNSCH

> Fuente: trabajo semestral de Diseño de Software (IS-387) y propuesta de trabajo final de Construcción y Evolución de Software (IS-388).
> Este archivo es la **fuente de verdad de requisitos** para Spec Kit. Los agentes deben leerlo antes de `/speckit.specify`.

## 1. Problema
La Dirección de Bienestar Universitario (DBU) de la UNSCH gestiona las citas de salud de los estudiantes con procesos manuales o dispersos: los estudiantes no conocen la disponibilidad real de horarios, hay duplicidad y conflictos de citas, pérdida de información clínica, agendas médicas desorganizadas y no existen reportes para el seguimiento.

## 2. Solución propuesta
Aplicación web que permita: gestionar usuarios y permisos; consultar horarios disponibles; agendar, cancelar y reprogramar citas; registrar la atención médica; gestionar el historial clínico; emitir recetas digitales; administrar medicamentos (farmacia); gestionar horarios médicos; aplicar penalidades por inasistencia; enviar notificaciones y generar reportes.

## 3. Actores (roles)
| Rol | Descripción |
|---|---|
| Estudiante | Paciente. Consulta horarios, agenda/cancela/reprograma citas, ve su historial clínico y recetas. |
| Médico / Especialista | Ve sus citas asignadas, registra atención, actualiza historial clínico, emite recetas. |
| Administrador DBU | Gestiona usuarios, roles, horarios médicos, penalidades, farmacia y reportes. |
| Sistema (proceso programado) | Envía recordatorios y marca inasistencias automáticamente. |

## 4. Requisitos funcionales (numeración oficial de la tabla 1.1)
| N° | Requisito |
|---|---|
| **Gestión de usuarios y seguridad** | |
| RF01 | Registrar usuarios (administrador, médico y estudiante). |
| RF02 | Autenticación mediante usuario (correo institucional) y contraseña. |
| RF03 | Gestionar roles y permisos según el tipo de usuario. |
| RF04 | Actualizar datos del usuario. |
| RF05 | Cerrar sesión de manera segura. |
| RF06 | Recuperar contraseña mediante correo institucional. |
| **Gestión de citas médicas** | |
| RF07 | Agendar citas médicas mediante la página web. |
| RF08 | Mostrar horarios disponibles según la disponibilidad del personal médico. |
| RF09 | Cancelar citas programadas. |
| RF10 | Reprogramar citas médicas. |
| RF11 | Mostrar al médico la lista de citas asignadas. |
| RF12 | Permitir al estudiante consultar el historial de sus citas. |
| RF13 | Enviar notificaciones automáticas sobre citas programadas, canceladas o reprogramadas. |
| RF14 | Registrar las inasistencias de los estudiantes. |
| RF15 | Aplicar penalidades o restricciones temporales por acumulación de inasistencias. |
| **Atención médica** | |
| RF16 | Registrar síntomas y observaciones del paciente. |
| RF17 | Almacenar cada consulta realizada. |
| **Historial clínico** | |
| RF18 | Almacenar el historial clínico de cada estudiante. |
| RF19 | Consultar antecedentes médicos del estudiante. |
| RF20 | Actualizar automáticamente el historial clínico tras cada consulta. |
| **Administración** | |
| RF21 | Gestionar horarios de atención médica. |
| RF22 | Generar reportes de citas realizadas. |
| **Ampliación IS-388 (propuesta)** | |
| RF23 | Emitir recetas digitales asociadas a una consulta. |
| RF24 | Administrar medicamentos (inventario, stock mínimo, vencimiento) de la farmacia universitaria. |
| RF25 | Ofrecer al estudiante un asistente virtual que responda preguntas sobre el uso del sistema y su reglamento. |

> ⚠️ En la tabla 1.3 del documento de diseño algunos RF aparecen con otra numeración (RF19, RF21–RF24). Usar **siempre** la numeración de esta tabla.

## 5. Requisitos no funcionales
| N° | Requisito | Criterio medible propuesto |
|---|---|---|
| RNF01 | Interfaz sencilla e intuitiva | Agendar una cita en ≤ 3 pasos; diseño fiel a los prototipos de Stitch. |
| RNF02 | Respuesta rápida | p95 de la API < 500 ms; LCP < 2,5 s en 4G. |
| RNF03 | Acceso protegido con usuario y contraseña | Contraseñas con hash PBKDF2/Web Crypto; sesión en cookie HttpOnly + Secure + SameSite. |
| RNF04 | Funciones restringidas por rol | Autorización verificada en el servidor en cada endpoint (no solo ocultar botones). |
| RNF05 | Información almacenada de forma segura | Base de datos D1; datos clínicos solo visibles para el propio estudiante, médicos tratantes y admin; datos ficticios en la demo (Ley 29733). |
| RNF06 | Accesible desde navegador | Responsive 375 px – 1440 px; WCAG 2.1 AA en contraste y teclado. |
| RNF07 | Disponible en horario universitario | Despliegue en Cloudflare Workers (edge global). |

## 6. Casos de uso
| CU | Nombre | RF | Actor |
|---|---|---|---|
| CU-01 | Acceder al sistema | RF02, RF05 | Todos |
| CU-02 | Gestionar perfil de usuario | RF04, RF06 | Todos |
| CU-03 | Administrar usuarios y permisos | RF01, RF03 | Admin |
| CU-04 | Consultar horarios disponibles | RF08 | Estudiante, Médico |
| CU-05 | Agendar cita médica | RF07 | Estudiante |
| CU-06 | Cancelar cita médica | RF09 | Estudiante |
| CU-07 | Reprogramar cita médica | RF10 | Estudiante |
| CU-08 | Consultar historial de citas | RF12 | Estudiante |
| CU-09 | Gestionar citas asignadas | RF11 | Médico |
| CU-10 | Gestionar penalidades por inasistencia | RF14, RF15 | Admin, Sistema |
| CU-11 | Enviar notificaciones de citas | RF13 | Sistema |
| CU-12 | Registrar atención médica | RF16, RF17 | Médico |
| CU-13 | Consultar historial clínico | RF19 | Médico, Estudiante |
| CU-14 | Actualizar historial clínico | RF18, RF20 | Médico / Sistema |
| CU-15 | Gestionar horarios de atención médica | RF21 | Admin |
| CU-16 | Generar reportes | RF22 | Admin |
| CU-17 *(nuevo)* | Emitir receta digital | RF23 | Médico |
| CU-18 *(nuevo)* | Gestionar medicamentos de farmacia | RF24 | Admin |
| CU-19 *(nuevo)* | Consultar al asistente virtual | RF25 | Estudiante |

### Resumen de flujos (de las descripciones detalladas del IS-387)
- **CU-01 Acceder:** correo institucional + contraseña → valida credenciales → identifica rol → redirige al panel del rol. Alternos: credenciales incorrectas ("Correo electrónico o contraseña incorrectos", limpia la contraseña); cuenta suspendida o sin rol (alerta, no ingresa); enlace "¿Olvidaste tu contraseña?".
- **CU-02 Perfil:** pestañas *Información Personal*, *Seguridad*, *Notificaciones*. Valida formato (teléfono, contraseñas iguales). Error de conexión: mantiene los datos en pantalla.
- **CU-03 Usuarios:** tabla con filtros por pestaña (Todos, Administrador, Médico, Estudiante) con conteos, búsqueda, botón "+ Nuevo Usuario", edición en modal, eliminar/desactivar con confirmación. Búsqueda sin resultados: "Usuario no encontrado".
- **CU-04 Horarios:** tarjetas resumen (Disponibles / Ocupados del mes), calendario, lista de médicos por fecha, cuadrícula de bloques (verde libre, rojo ocupado). Sin programación: "No hay horarios disponibles".
- **CU-05 Agendar:** especialidad → médico → fecha → bloque → motivo → confirmar. Si el bloque se acaba de reservar por otro usuario, se impide y se notifica (control de concurrencia). Permite retroceder sin perder datos.
- **CU-06 Cancelar:** seleccionar cita programada, motivo obligatorio, confirmar. Con menos de 24 h de anticipación se advierte penalidad por cancelación tardía.
- **CU-07 Reprogramar:** elegir nueva fecha y bloque disponibles; datos obligatorios.
- **CU-08 Historial de citas:** lista con estados (Programada, Atendida, Cancelada, Inasistencia) y filtros.
- **CU-09 Citas asignadas:** agenda del médico del día/semana; marcar asistencia o inasistencia.
- **CU-10 Penalidades:** tarjetas resumen (Total, Activas, Cumplidas, Revocadas), filtros por estado y tipo, tarjeta por penalidad (estudiante, cita, motivo, días de suspensión, fecha), "Revocar Penalidad" con modal de confirmación; justificación documentada → perdón de la falta.
- **CU-11 Notificaciones:** proceso programado detecta citas próximas, arma el mensaje con plantilla (paciente, médico, especialidad, fecha, hora, consultorio), envía y registra el envío. Correo vacío o fallo → registra error y alerta al admin.
- **CU-12 Atención médica:** "Pacientes en espera" → ficha con secciones: 1 Datos y triaje, 2 Anamnesis/motivo, 3 Examen físico, 4 Diagnóstico (CIE-10), 5 Tratamiento y receta, 6 Observaciones/descanso médico. "Guardar Consulta" valida obligatorios ("Faltan completar síntomas u observaciones"), guarda, marca la cita "Atendida" y retira al paciente de la lista.
- **CU-13 / CU-14 Historial clínico:** búsqueda de estudiante, antecedentes (grupo sanguíneo, alergias, riesgo, vacunación), atenciones previas desplegables; se actualiza automáticamente al guardar una consulta.
- **CU-15 Horarios médicos:** el admin define bloques por médico, día y turno; valida cruces.
- **CU-16 Reportes:** citas por estado/especialidad/médico/periodo; inasistencias y sanciones; consumo de medicamentos; exportación CSV/PDF.

## 7. Reglas de negocio (de los prototipos de la propuesta)
| ID | Regla | Estado |
|---|---|---|
| RN01 | Las citas se agendan en bloques de **30 minutos**. | Confirmado en prototipo |
| RN02 | La cancelación o reprogramación debe hacerse con **≥ 24 horas** de anticipación; si no, cuenta como cancelación tardía. | Confirmado |
| RN03 | **2 inasistencias injustificadas** inhabilitan la reserva en todas las especialidades. | Confirmado |
| RN04 | Duración de la suspensión: **30 días calendario** (un prototipo dice 15 días). | ⚠️ Resolver en `/speckit.clarify` |
| RN05 | Límite de **2 cancelaciones por ciclo** académico. | ⚠️ Confirmar |
| RN06 | Tolerancia de llegada: **10 minutos**; pasado ese tiempo la cita puede marcarse como inasistencia. | Confirmado |
| RN07 | Un estudiante no puede tener dos citas programadas que se crucen ni más de una cita activa por especialidad. | ⚠️ Confirmar |
| RN08 | Un bloque horario solo puede tener una cita activa (evitar doble reserva). | Confirmado |
| RN09 | Justificación de inasistencia: presentar sustento a la DBU en un máximo de 48 h; el admin puede revocar la penalidad. | Confirmado |
| RN10 | Correo institucional con dominio `@unsch.edu.pe`. | Confirmado |
| RN11 | Atención gratuita (Ley Universitaria 30220); no hay pagos. | Confirmado |
| RN12 | Medicamentos: alerta de stock mínimo y de vencimiento próximo (< 90 días). | Confirmado |

## 8. Especialidades y horarios (seed)
| Especialidad | Días | Horario |
|---|---|---|
| Medicina General | Lun–Vie | 08:00–18:00 |
| Odontología | Lun–Vie | 08:00–16:00 |
| Psicología y Psicopedagogía | Lun–Sáb | 08:30–17:00 |
| Nutrición y Dietética | Lun, Mié, Vie | 09:00–13:00 |
| Tópico de Urgencias | Todos los días | 24 h, **sin cita** (solo informativo) |

Atención presencial de la DBU: Lun–Vie 07:30–16:30, Pabellón de Bienestar, Ciudad Universitaria.

## 9. Modelo de dominio (versión final IS-387, ver `ui/00-modelo-de-dominio-final.png`)
- **Usuario** (codUsuario, correoInstitucional, contraseña, estado) con especializaciones **Estudiante** (codEstudiante, nombres, apellidos, escuelaProfesional), **Médico** (codMédico, nombres, apellidos, especialidad, teléfono) y **Administrador** (codAdmin, nombres, apellidos).
- **Especialidad** (idEspecialidad, nombreEspecialidad, descripción) 1—* Médico.
- **HorarioAtención** (idHorario, fecha, horaInicio, horaFin, estadoDisponibilidad) — * por Médico; `verificarCruces()`.
- **CitaMédica** (idCita, fechaRegistro, estadoCita) — Estudiante 1—*, HorarioAtención 1—0..1, Especialidad; `cancelarCita()`, `reprogramarCita()`, `validarDisponibilidad()`.
- **Consulta** (idConsulta, fechaAtención, horaAtención, motivoConsulta) — 0..1 por cita; compone **Diagnóstico** (descripción, tipoDiagnóstico, código CIE-10), **Tratamiento** (indicaciones, duraciónDías) y **Receta** (fechaEmisión, detalleMedicamentos).
- **HistorialClínico** (idHistorial, númeroHistorial, observaciones) 1—1 Estudiante, 1—* Consulta.
- **Penalidad** (idPenalidad, motivo, estadoPenalidad: Activa/Cumplida/Revocada, díasSuspensión, fechaInicio, fechaFin).
- **Notificación** (asunto, mensaje, fechaEnvío, canal, estado).
- **Reporte** (idReporte, tipoReporte, fechaGeneración, datosContenido).
- *Nuevo IS-388:* **Medicamento** (código, nombre, presentación, stock, stockMínimo, lote, fechaVencimiento) y **DetalleReceta** (medicamento, dosis, frecuencia, duración, cantidad).

## 10. Pantallas de referencia (Google Stitch) en `ui/`
| Archivo | Pantalla | CU |
|---|---|---|
| 07-login.png | Inicio de sesión institucional | CU-01 |
| 03-dashboard-estudiante.png | Dashboard del estudiante | CU-04, CU-08 |
| 01-horarios-reserva.png | Horarios disponibles y reserva en 3 pasos | CU-04, CU-05 |
| 02-mis-citas.png | Mis citas y cancelación | CU-06, CU-07, CU-08 |
| 04-historial-clinico-recetas.png | Historial clínico y recetas | CU-13, CU-17 |
| 06-portal-medico.png | Portal médico: registro de atención | CU-09, CU-12, CU-14 |
| 05-panel-admin-farmacia.png | Panel administrativo, usuarios, farmacia, penalidades, reportes | CU-03, CU-10, CU-15, CU-16, CU-18 |

## 11. Fuera de alcance (salvo que el docente lo pida)
Integración real con el SGA ("Sincronizar SGA"), Mesa de Partes Virtual (solo enlace externo), pagos, telemedicina/videollamada, app móvil nativa, firma digital certificada. El conmutador "Rol activo: Estudiante/Médico/Admin" del prototipo es solo para la demo: en producción el rol lo determina la sesión.
