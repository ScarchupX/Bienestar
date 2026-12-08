# Especificación de feature: Base del sistema, acceso y administración de usuarios

**Rama de la feature**: `001-base-access-user-admin`

**Creada**: 2026-12-06

**Estado**: Borrador

**Entrada**: Feature 001 del "Sistema Web de Gestión de Citas de Bienestar Universitario UNSCH".
Fuente de verdad: `docs/contexto/requisitos.md` (secciones 3, 4, 6 y 9) y las pantallas
`docs/contexto/ui/07-login.png` y `docs/contexto/ui/05-panel-admin-farmacia.png` (sección
"Gestión de Usuarios, Roles y Permisos"). Casos de uso: CU-01, CU-02 y CU-03 (RF01–RF06).

**Qué y por qué**: la Dirección de Bienestar Universitario (DBU) necesita que estudiantes, médicos
y administradores accedan con su cuenta institucional y vean solo lo que su rol permite, como base
para gestionar después citas y atención clínica.

## Clarificaciones (Clarifications)

### Sesión 2026-12-06

- P: ¿Cómo recibe su primera contraseña un usuario creado por el administrador? → R: Mediante un
  enlace de activación de un solo uso enviado a su correo institucional, válido 72 horas; el
  administrador nunca conoce ni fija la contraseña (FR-027).
- Decisiones de los analistas registradas en `docs/PROMPTS.md` (001-b), confirmadas en esta sesión:
  - P: ¿Existe registro público de usuarios? → R: No; solo el administrador crea usuarios (los
    estudiantes reales vendrían del SGA, fuera de alcance) (FR-025).
  - P: ¿Cuántos roles puede tener un usuario? → R: Exactamente uno (FR-009).
  - P: ¿Cuándo caduca la sesión y qué hace "Cerrar sesión"? → R: Tras 8 horas de inactividad;
    cerrar sesión la invalida de inmediato (FR-006, FR-007).
  - P: ¿Cuál es la política de bloqueo por intentos fallidos? → R: 15 minutos tras 5 intentos
    fallidos consecutivos (FR-004).
  - P: ¿Cómo funciona el enlace de recuperación? → R: Un solo uso, caduca a los 30 minutos y, si el
    envío de correo no está configurado, queda en la bandeja simulada visible para el
    administrador (FR-022, FR-023).
  - P: ¿Qué significa desactivar a un usuario? → R: Baja lógica; nunca se borran datos clínicos ni
    de otro tipo (FR-033).
  - P: ¿Se implementa el conmutador "Rol activo" del prototipo? → R: No; el rol viene de la sesión
    (FR-012).
- P: En la bandeja de correo simulada, ¿el administrador puede ver y usar los enlaces de activación y
  de restablecimiento de otros usuarios? → R: Sí, en todos los entornos; cada apertura de un mensaje
  con enlace queda en el registro de eventos de seguridad y el usuario ve en su perfil la fecha de su
  última activación o restablecimiento de contraseña (FR-023, FR-034, FR-016).
- P: Cuando el administrador suspende una cuenta, ¿la suspensión dura hasta que él la reactive a
  mano, o puede tener una fecha de fin automática? → R: Sin fecha de fin; dura hasta que el
  administrador la reactive, y el motivo de la suspensión es obligatorio (FR-030).
- P: ¿El administrador debe poder consultar en esta feature el registro de eventos de seguridad de un
  usuario, o por ahora solo se registran? → R: El ícono "historial" de cada fila de la tabla de
  usuarios abre un panel con los eventos de seguridad de ese usuario, del más reciente al más
  antiguo, paginado (FR-034a).
- Correcciones derivadas del checklist `checklists/security-a11y-ui.md`:
  - P: ¿Cómo se concilia que el administrador no conozca la contraseña con que pueda usar los
    enlaces de la bandeja simulada? → R: El administrador nunca ve, fija ni recibe contraseñas; se
    acepta el riesgo de que use un enlace de la bandeja simulada, mitigado con el registro de
    auditoría y la fecha visible para el usuario (CHK019; FR-027, FR-023).
  - P: ¿Qué es "entorno de demostración" y en cuál corre la instancia publicada para el curso? →
    R: Demostración es cualquier instancia con datos ficticios y modo demostración activo, incluida
    la instancia pública del curso; producción es la operación real de la DBU con datos reales, sin
    modo demostración ni cuentas de demostración (CHK026; FR-008, FR-036a, SC-010).
  - P: ¿Dónde vive la gestión de usuarios? → R: Como en el prototipo, es una sección de la página
    "Panel Administrativo", junto con la bandeja de correo simulada; la feature 004 añade a esa
    misma página los KPIs, farmacia, reportes y penalidades (CHK042; FR-028a).
- Decisiones del plan llevadas a la spec (hallazgo U1 de `/speckit.analyze`):
  - P: ¿El contador de intentos fallidos caduca con el tiempo? → R: No; solo se reinicia tras un
    acceso correcto, al terminar un bloqueo o al restablecer la contraseña (CHK001; FR-004).
  - P: ¿Hay un límite de solicitudes de recuperación de contraseña? → R: Sí, 3 por cuenta en una
    hora; las adicionales reciben el mismo mensaje neutro pero no generan enlace (CHK004; FR-021).
  - P: ¿Un usuario puede tener varias sesiones abiertas a la vez? → R: Sí; cada una caduca por
    separado (CHK006; FR-007).
  - P: ¿Reactivar una cuenta suspendida o inactiva obliga a fijar una contraseña nueva? → R: No;
    conserva la contraseña anterior (CHK011; FR-030).
  - P: ¿Qué significa "cuenta sin rol"? → R: Que falta la ficha de su rol (datos de estudiante,
    médico o administrador) (CHK016; FR-003).

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia de usuario 1 - Acceder al sistema según el rol (Prioridad: P1)

Un estudiante, un médico o un administrador abre el portal, ingresa su correo institucional
`@unsch.edu.pe` y su contraseña, y llega a la página de inicio de su rol, dentro de la estructura
institucional (barra lateral con el menú de su rol y barra superior con migas de pan, campana de
notificaciones y su nombre y rol). Al terminar, cierra sesión de forma segura.
Trazabilidad: **RF02, RF05 / CU-01; RF03 / CU-03**.

**Por qué esta prioridad**: sin acceso autenticado y separado por rol no existe ninguna otra
funcionalidad del sistema; es el MVP sobre el que se construyen las features 002–004.

**Prueba independiente**: con los datos de demostración, iniciar sesión con un usuario de cada rol,
verificar que cada uno llega a su inicio y ve solo su menú, probar credenciales erróneas, el bloqueo
temporal y el cierre de sesión.

**Escenarios de aceptación**:

1. **Dado** un estudiante activo, **Cuando** ingresa su correo institucional y su contraseña
   correctos y pulsa "Iniciar Sesión", **Entonces** accede a la página de inicio del estudiante y
   el menú lateral muestra solo las opciones del rol Estudiante.
2. **Dado** un médico activo y un administrador activo, **Cuando** cada uno inicia sesión,
   **Entonces** cada uno llega a la página de inicio de su propio rol con el menú de ese rol.
3. **Dado** un usuario en la pantalla de inicio de sesión, **Cuando** ingresa un correo no
   registrado o una contraseña incorrecta, **Entonces** ve el mensaje "Correo electrónico o
   contraseña incorrectos", el campo de contraseña se limpia y el correo se conserva.
4. **Dado** un usuario cuya cuenta está suspendida o inactiva, **Cuando** ingresa credenciales
   correctas, **Entonces** no accede y ve una alerta que indica que su cuenta está suspendida o
   inactiva y que debe comunicarse con la DBU.
5. **Dado** un usuario cuya cuenta no tiene rol asignado, **Cuando** ingresa credenciales correctas,
   **Entonces** no accede y ve una alerta que indica que su cuenta no tiene un rol asignado y que
   debe comunicarse con la DBU.
6. **Dado** una cuenta con 4 intentos fallidos consecutivos, **Cuando** se produce el quinto intento
   fallido, **Entonces** la cuenta queda bloqueada temporalmente durante 15 minutos y se informa al
   usuario cuándo podrá intentarlo de nuevo; durante el bloqueo, ni siquiera la contraseña correcta
   permite el acceso.
7. **Dado** un usuario con sesión iniciada, **Cuando** pulsa "Cerrar sesión", **Entonces** la sesión
   queda invalidada, se le lleva a la pantalla de inicio de sesión y ni el botón "Atrás" del
   navegador ni la reutilización de la sesión anterior le devuelven acceso a páginas protegidas.
8. **Dado** un estudiante con sesión iniciada, **Cuando** intenta abrir directamente la dirección de
   una página o función reservada a médicos o administradores, **Entonces** el sistema le niega el
   acceso aunque conozca la dirección.
9. **Dado** el entorno de demostración (p. ej. la instancia pública del curso), **Cuando** se abre
   la pantalla de inicio de sesión,
   **Entonces** se muestra el panel "Accesos de Prueba" con un usuario ficticio por rol, y al pulsar
   uno se autocompletan el correo y la contraseña sin iniciar sesión automáticamente.
10. **Dado** el entorno de producción, **Cuando** se abre la pantalla de inicio de sesión,
    **Entonces** el panel "Accesos de Prueba" no se muestra ni sus credenciales están disponibles.
11. **Dado** un usuario sin sesión, **Cuando** intenta abrir cualquier página protegida,
    **Entonces** se le lleva a la pantalla de inicio de sesión y, tras autenticarse, vuelve a la
    página solicitada si su rol tiene permiso para verla o, si no, a la página de inicio de su rol.

---

### Historia de usuario 2 - Administrar usuarios y permisos (Prioridad: P2)

El administrador de la DBU gestiona el directorio de usuarios: consulta la tabla con pestañas por
rol y sus conteos, busca por DNI, código o apellido, crea y edita usuarios en un modal, y cambia su
estado (activar, suspender, desactivar) con confirmación.
Trazabilidad: **RF01, RF03 / CU-03**.

**Por qué esta prioridad**: no existe registro público; el administrador es la única vía para dar
de alta a médicos, estudiantes y otros administradores, y para retirar el acceso cuando corresponde.

**Prueba independiente**: con el usuario administrador de demostración, crear un estudiante, activar
su cuenta con el enlace de la bandeja de correo simulada, buscarlo por su código, editarlo,
suspenderlo y comprobar que ya no puede ingresar; reactivarlo y comprobar que vuelve a ingresar.

**Escenarios de aceptación**:

1. **Dado** un administrador, **Cuando** abre "Panel Administrativo" en el menú y llega a la sección
   "Gestión de Usuarios, Roles y Permisos", **Entonces** ve la tabla con las columnas Nombre
   completo (con correo), DNI / Código, Rol asignado, Escuela / Especialidad, Estado y Acciones, y
   las pestañas Todos, Estudiantes, Médicos y Administradores, cada una con su conteo.
2. **Dado** la tabla de usuarios, **Cuando** el administrador escribe un DNI, un código o un
   apellido en el buscador, **Entonces** la tabla muestra solo los usuarios coincidentes dentro de la
   pestaña activa.
3. **Dado** una búsqueda sin coincidencias, **Cuando** se aplica, **Entonces** se muestra el mensaje
   "Usuario no encontrado".
4. **Dado** más usuarios que los que caben en una página, **Cuando** el administrador navega con
   "Anterior" y "Siguiente", **Entonces** ve la página correspondiente y el texto "Mostrando X a Y
   de Z registros".
5. **Dado** el administrador, **Cuando** pulsa "+ Nuevo Usuario", elige el rol y completa los datos
   obligatorios de ese rol, **Entonces** el usuario se crea en estado Activo con la marca "Activación
   pendiente", aparece en la tabla, los conteos de las pestañas se actualizan y se envía el enlace de
   activación a su correo institucional.
6. **Dado** el formulario de nuevo usuario, **Cuando** el correo no termina en `@unsch.edu.pe`, el
   correo o el DNI ya existen, o el código ya existe para ese rol, **Entonces** el usuario no se crea
   y se indica en el propio campo el motivo del error.
7. **Dado** un usuario existente, **Cuando** el administrador lo edita en el modal y guarda,
   **Entonces** los cambios se reflejan en la tabla.
8. **Dado** un usuario activo, **Cuando** el administrador elige "Suspender", indica el motivo
   (obligatorio) y confirma en el diálogo que nombra al usuario, **Entonces** el estado pasa a
   Suspendido, sus sesiones abiertas terminan de inmediato y no puede volver a ingresar hasta ser
   reactivado.
9. **Dado** un usuario suspendido, **Cuando** el administrador elige "Activar" y confirma,
   **Entonces** el estado pasa a Activo y el usuario puede volver a ingresar.
10. **Dado** un usuario, **Cuando** el administrador elige "Desactivar", indica el motivo (obligatorio)
    y confirma, **Entonces** el usuario pasa a estado Inactivo (baja lógica): no puede ingresar, sus
    datos se conservan y puede reactivarse más adelante.
11. **Dado** un usuario con activación pendiente, **Cuando** abre el enlace de activación vigente y
    fija una contraseña que cumple la política, **Entonces** la marca "Activación pendiente"
    desaparece y puede iniciar sesión; si el enlace caducó, el administrador puede reenviarlo.
12. **Dado** un administrador, **Cuando** intenta suspender o desactivar su propia cuenta o la del
    último administrador activo, **Entonces** el sistema lo impide y explica el motivo.
13. **Dado** un usuario de la tabla, **Cuando** el administrador pulsa su ícono "historial",
    **Entonces** se abre un panel con los eventos de seguridad de ese usuario (fecha y hora, tipo,
    autor y detalle), del más reciente al más antiguo y paginado; si no hay eventos, se indica "Sin
    eventos registrados".
14. **Dado** un médico o un estudiante, **Cuando** intenta abrir la administración de usuarios o
    ejecutar cualquiera de sus operaciones, **Entonces** el sistema le niega el acceso.

---

### Historia de usuario 3 - Recuperar la contraseña olvidada (Prioridad: P2)

Un usuario que olvidó su contraseña la recupera mediante un enlace enviado a su correo institucional.
El enlace sirve una sola vez y caduca.
Trazabilidad: **RF06 / CU-02**.

**Por qué esta prioridad**: sin recuperación, cada olvido exige la intervención manual del
administrador; además, también es la vía para que una cuenta bloqueada o recién creada recupere el
acceso sin compartir contraseñas.

**Prueba independiente**: solicitar la recuperación para un usuario de demostración, abrir el enlace
desde la bandeja de correo simulada, fijar una contraseña nueva, ingresar con ella y comprobar que el
mismo enlace ya no funciona.

**Escenarios de aceptación**:

1. **Dado** la pantalla de inicio de sesión, **Cuando** el usuario pulsa "¿Olvidó su contraseña
   institucional?" e ingresa su correo, **Entonces** ve siempre el mismo mensaje neutro ("Si el
   correo está registrado, recibirá un enlace para restablecer su contraseña"), exista o no la
   cuenta.
2. **Dado** una cuenta registrada y activa, **Cuando** se solicita la recuperación, **Entonces** se
   genera un enlace de un solo uso que caduca a los 30 minutos y se envía al correo institucional
   (o queda en la bandeja de correo simulada si el envío real no está habilitado).
3. **Dado** un enlace válido, **Cuando** el usuario lo abre y fija una contraseña nueva que cumple la
   política, **Entonces** la contraseña se actualiza, el enlace queda inutilizado, se cierran todas
   sus sesiones abiertas y se le lleva a iniciar sesión.
4. **Dado** un enlace ya usado, caducado o reemplazado por una solicitud posterior, **Cuando** se
   abre, **Entonces** se informa que el enlace no es válido y se ofrece solicitar uno nuevo.
5. **Dado** una cuenta bloqueada temporalmente por intentos fallidos, **Cuando** el usuario completa
   la recuperación, **Entonces** el bloqueo se levanta.

---

### Historia de usuario 4 - Gestionar el perfil propio (Prioridad: P3)

Cualquier usuario autenticado consulta y actualiza sus datos en "Mi Perfil", organizado en las
pestañas Información Personal, Seguridad y Notificaciones.
Trazabilidad: **RF04 / CU-02**.

**Por qué esta prioridad**: mejora la calidad de los datos de contacto y permite al usuario cambiar
su contraseña, pero el sistema es usable sin ella.

**Prueba independiente**: con cualquier usuario de demostración, cambiar el teléfono, cambiar la
contraseña y las preferencias de notificación, cerrar sesión y verificar que todo persiste.

**Escenarios de aceptación**:

1. **Dado** un usuario autenticado, **Cuando** abre "Mi Perfil" en la pestaña Información Personal,
   **Entonces** ve sus datos institucionales (nombres, apellidos, DNI, correo, código, rol y escuela
   o especialidad) como solo lectura y puede editar su teléfono de contacto.
2. **Dado** la pestaña Seguridad, **Cuando** el usuario la abre, **Entonces** ve la fecha de su última
   activación o restablecimiento de contraseña.
3. **Dado** la pestaña Información Personal, **Cuando** el usuario ingresa un teléfono con formato
   inválido, **Entonces** se le indica el formato esperado al salir del campo y no se guarda.
4. **Dado** la pestaña Seguridad, **Cuando** el usuario ingresa su contraseña actual correcta y una
   nueva contraseña que cumple la política, repetida igual en la confirmación, **Entonces** la
   contraseña se actualiza y se cierran sus otras sesiones abiertas.
5. **Dado** la pestaña Seguridad, **Cuando** la contraseña actual es incorrecta o la nueva y su
   confirmación no coinciden, **Entonces** no se cambia la contraseña y se indica el error en el
   campo correspondiente.
6. **Dado** la pestaña Notificaciones, **Cuando** el usuario activa o desactiva el aviso por correo
   de cada tipo de notificación y guarda, **Entonces** sus preferencias se conservan.
7. **Dado** cualquier pestaña con cambios sin guardar, **Cuando** falla la conexión al guardar,
   **Entonces** se muestra un error con opción de reintentar y los datos ingresados permanecen en
   pantalla.

---

### Casos límite (Edge Cases)

- Correo ingresado con mayúsculas o espacios al inicio o al final: se normaliza y se trata como el
  mismo correo.
- Correo con dominio distinto de `@unsch.edu.pe` en el inicio de sesión: se responde con el mismo
  mensaje genérico de credenciales incorrectas (no se revela si el dominio o la cuenta existen).
- Intentos fallidos contra un correo no registrado: el mensaje y el tiempo de respuesta son iguales
  a los de un correo registrado, para no revelar qué cuentas existen.
- Usuario suspendido mientras navega: su siguiente acción se rechaza y se le lleva a la pantalla de
  inicio de sesión con la alerta de cuenta suspendida.
- Sesión inactiva durante más de 8 horas: caduca; la siguiente acción lleva al inicio de sesión sin
  perder la página a la que intentaba ir.
- Dos administradores editan al mismo usuario a la vez: el segundo en guardar recibe un aviso de que
  los datos cambiaron y debe recargarlos, en lugar de sobrescribirlos en silencio.
- Varias solicitudes de recuperación seguidas: solo el enlace más reciente es válido.
- Usuario con activación pendiente que intenta iniciar sesión o solicita recuperar la contraseña:
  no puede ingresar (mensaje genérico de credenciales) y la recuperación le envía un nuevo enlace de
  activación en lugar de uno de restablecimiento.
- Enlace de activación caducado (más de 72 horas): se informa que no es válido y que debe pedir a la
  DBU que lo reenvíe.
- Un estudiante con penalidad activa por inasistencias (feature 004) sigue pudiendo iniciar sesión;
  la penalidad restringe la reserva de citas, no el acceso. Solo el estado de cuenta Suspendido o
  Inactivo impide ingresar.
- Ítems del menú cuyos módulos aún no se han entregado (features 002–004): se muestran deshabilitados
  con la etiqueta "Próximamente" y no son navegables.
- Pantalla de 375 px: la barra lateral se colapsa en un menú desplegable y la tabla de usuarios
  sigue siendo legible sin desbordar la página horizontalmente.

## Requisitos (Requirements) *(obligatorio)*

### Requisitos funcionales (Functional Requirements)

**Acceso y sesión (CU-01)**

- **FR-001** (RF02 / CU-01): El sistema DEBE autenticar a los usuarios con correo institucional
  `@unsch.edu.pe` (RN10) y contraseña.
- **FR-002** (RF02 / CU-01): Ante credenciales incorrectas, el sistema DEBE mostrar exactamente
  "Correo electrónico o contraseña incorrectos", limpiar el campo de contraseña y conservar el correo,
  sin revelar cuál de los dos datos falló ni si la cuenta existe.
- **FR-003** (RF02 / CU-01): El sistema DEBE impedir el acceso a cuentas en estado Suspendido o
  Inactivo, o sin rol asignado, y mostrar la alerta correspondiente solo después de validar las
  credenciales. Una cuenta está "sin rol" cuando le falta la ficha de su rol (los datos de
  estudiante, médico o administrador que corresponden al rol asignado).
- **FR-004** (RF02 / CU-01): El sistema DEBE bloquear temporalmente una cuenta durante 15 minutos
  tras 5 intentos fallidos consecutivos, e informar al usuario el tiempo restante. El contador de
  intentos fallidos no caduca con el tiempo: solo se reinicia tras un acceso correcto, al terminar
  un bloqueo o al restablecer la contraseña.
- **FR-005** (RF02 / CU-01; RF03 / CU-03): Tras autenticarse, el sistema DEBE llevar al usuario a la
  página de inicio de su rol o a la página protegida que había solicitado, si su rol tiene permiso.
- **FR-006** (RF05 / CU-01): El sistema DEBE permitir cerrar la sesión e invalidarla de inmediato,
  de modo que no pueda reutilizarse desde ningún dispositivo ni copia.
- **FR-007** (RF05 / CU-01): Las sesiones DEBEN caducar tras 8 horas de inactividad. Un mismo
  usuario puede tener varias sesiones abiertas a la vez (por ejemplo, en distintos dispositivos);
  cada una caduca por separado.
- **FR-008** (RF02 / CU-01): El sistema distingue tres entornos: **local** (equipo de cada
  desarrollador), **demostración** (cualquier instancia con datos ficticios y modo demostración
  activo, incluida la instancia pública desplegada para el curso) y **producción** (operación real
  de la DBU con datos reales). En los entornos local y de demostración, la pantalla de inicio de
  sesión DEBE mostrar el panel "Accesos de Prueba" con un usuario ficticio por rol que autocompleta
  el formulario; en producción el panel y sus credenciales NO DEBEN estar disponibles. Cuando la
  constitución (principio IX) habla del despliegue a producción, se refiere al despliegue automático
  de la rama principal; para el curso, ese despliegue es la instancia de demostración, por lo que
  ambas definiciones no se contradicen.

**Roles y permisos (CU-01, CU-03)**

- **FR-009** (RF03 / CU-03): Cada usuario DEBE tener exactamente un rol: Estudiante, Médico o
  Administrador.
- **FR-010** (RF03 / CU-03): El sistema DEBE verificar, en cada operación y no solo en la interfaz,
  que el rol del usuario autenticado tiene permiso para ejecutarla, y negarla en caso contrario.
- **FR-011** (RF03 / CU-03): El menú lateral DEBE mostrar únicamente las opciones del rol del
  usuario: Estudiante (Inicio, Mis Citas, Horarios Disponibles, Historial Clínico, Recetas Médicas,
  Mi Perfil); Médico (Inicio, Agenda de Citas, Historial Clínico, Mi Perfil); Administrador (Inicio,
  Panel Administrativo, Mi Perfil). Las opciones de módulos aún no entregados DEBEN mostrarse
  deshabilitadas con la etiqueta "Próximamente".
- **FR-012** (RF03 / CU-03): El rol activo DEBE determinarse por la sesión; el sistema NO DEBE
  ofrecer un conmutador de rol como el del prototipo.

**Estructura común de la aplicación**

- **FR-013** (RF03 / CU-03): Toda página protegida DEBE mostrarse dentro de la estructura
  institucional definida en `docs/contexto/diseno-ui.md`: barra lateral con el logo "UNSCH /
  Bienestar Universitario", el menú del rol y el pie "UNSCH Fundada 1677 · Ayacucho, Perú" con la
  versión del sistema; barra superior con migas de pan, enlace externo "Mesa de Partes Virtual",
  campana de notificaciones con contador de no leídas, y nombre, rol y avatar con iniciales del
  usuario.
- **FR-014** (RF13 / CU-11): La campana DEBE mostrar el estado vacío "No tienes notificaciones"
  mientras no existan notificaciones (el contenido de las notificaciones lo entrega la feature 004).
- **FR-015** (RF02 / CU-01): La página de inicio de cada rol DEBE mostrar una bienvenida con el
  nombre del usuario y accesos directos a las opciones disponibles de su menú.

**Perfil (CU-02)**

- **FR-016** (RF04 / CU-02): El usuario DEBE poder consultar sus datos en "Mi Perfil" y editar su
  teléfono de contacto (celular peruano de 9 dígitos que empieza por 9); los datos institucionales
  (nombres, apellidos, DNI, correo, código, rol, escuela o especialidad) solo los modifica el
  administrador.
- **FR-017** (RF04 / CU-02): El usuario DEBE poder cambiar su contraseña indicando la actual y la
  nueva dos veces; al cambiarla, el sistema DEBE cerrar sus demás sesiones. La pestaña Seguridad
  DEBE mostrar la fecha de la última activación o restablecimiento de su contraseña.
- **FR-018** (RF04 / CU-02): Toda contraseña nueva DEBE tener al menos 8 caracteres, con al menos una
  letra y un número, y ser distinta de la actual.
- **FR-019** (RF04 / CU-02): El usuario DEBE poder activar o desactivar el aviso por correo de cada
  tipo de notificación (cita registrada, cancelada o reprogramada; recordatorio de cita; penalidad).
  Las notificaciones dentro de la aplicación no se pueden desactivar.
- **FR-020** (RF04 / CU-02): Las validaciones de formato DEBEN mostrarse junto al campo al salir de
  él, y si falla el guardado los datos ingresados DEBEN permanecer en pantalla.

**Recuperación de contraseña (CU-02)**

- **FR-021** (RF06 / CU-02): El sistema DEBE permitir solicitar el restablecimiento de contraseña
  con el correo institucional, respondiendo siempre con el mismo mensaje neutro. Se atienden como
  máximo 3 solicitudes por cuenta en una hora; las solicitudes adicionales reciben el mismo mensaje
  neutro, pero no generan enlace ni correo.
- **FR-022** (RF06 / CU-02): El enlace de restablecimiento DEBE ser de un solo uso, caducar a los
  30 minutos e invalidar los enlaces anteriores del mismo usuario.
- **FR-023** (RF06 / CU-02): Si el envío real de correo no está habilitado, el mensaje DEBE quedar en
  una bandeja de correo simulada que solo el administrador puede consultar, en cualquier entorno,
  como sección del "Panel Administrativo" (FR-028a).
  Cada vez que el administrador abre un mensaje que contiene un enlace de activación o de
  restablecimiento, el sistema DEBE registrarlo como evento de seguridad (FR-034).
- **FR-024** (RF06 / CU-02): Al restablecer la contraseña, el sistema DEBE cerrar todas las sesiones
  del usuario y levantar un bloqueo temporal vigente.

**Administración de usuarios (CU-03)**

- **FR-025** (RF01 / CU-03): Solo el administrador DEBE poder crear usuarios; NO DEBE existir
  registro público.
- **FR-026** (RF01 / CU-03): Al crear un usuario, el sistema DEBE exigir los datos comunes (nombres,
  apellidos, DNI de 8 dígitos, correo `@unsch.edu.pe`, rol) y los del rol: Estudiante (código de
  estudiante y escuela profesional), Médico (número de colegiatura CMP y especialidad), Administrador
  (cargo). El correo y el DNI DEBEN ser únicos en el sistema, y el código único dentro de su rol.
- **FR-027** (RF01 / CU-03): Al crear un usuario, el sistema DEBE enviar a su correo institucional
  un enlace de activación de un solo uso, válido durante 72 horas, con el que el usuario fija su
  primera contraseña (o dejarlo en la bandeja de correo simulada según FR-023). Ninguna pantalla ni
  mensaje DEBE permitir al administrador ver, fijar o recibir la contraseña de otro usuario. Se acepta
  como riesgo conocido que, cuando el envío real de correo no está habilitado, el administrador
  pueda abrir y usar un enlace de la bandeja simulada; ese riesgo se controla registrando cada
  apertura (FR-023, FR-034) y mostrando al usuario la fecha de su última activación o
  restablecimiento (FR-017). Hasta activarse, la cuenta no permite ingresar; el administrador DEBE
  poder reenviar el enlace, lo que invalida el anterior.
- **FR-028** (RF03 / CU-03): La tabla de usuarios DEBE ofrecer las pestañas Todos, Estudiantes, Médicos
  y Administradores con sus conteos, búsqueda por DNI, código o apellido, paginación de 10 registros
  y el mensaje "Usuario no encontrado" cuando no hay resultados.
- **FR-028a** (RF03 / CU-03): La gestión de usuarios DEBE ser una sección de la página "Panel
  Administrativo", como en el prototipo `05-panel-admin-farmacia.png`: encabezado guinda "Panel de
  Control Administrativo", luego la sección "Gestión de Usuarios, Roles y Permisos" y la sección
  "Bandeja de correo simulada" (FR-023). Cada sección DEBE tener un enlace directo propio y el
  encabezado de la página un índice de sus secciones. La feature 004 añadirá a esta misma página los
  KPIs, farmacia, reportes y penalidades, sin mover las secciones existentes.
- **FR-029** (RF01, RF03 / CU-03): El administrador DEBE poder editar los datos de un usuario en un
  modal; el rol no se cambia una vez creado el usuario.
- **FR-030** (RF03 / CU-03): El administrador DEBE poder cambiar el estado de un usuario entre
  Activo, Suspendido e Inactivo, previa confirmación en un diálogo que nombra al usuario y la
  acción. Suspender o desactivar DEBE exigir un motivo y terminar de inmediato las sesiones abiertas
  de ese usuario. La suspensión no tiene fecha de fin: dura hasta que un administrador reactive la
  cuenta. Reactivar una cuenta conserva su contraseña anterior.
- **FR-031** (RF03 / CU-03): El sistema DEBE impedir que un administrador suspenda o desactive su
  propia cuenta o la del último administrador activo.
- **FR-032** (RF03 / CU-03): El administrador DEBE poder enviar a cualquier usuario un enlace de
  restablecimiento de contraseña con las mismas reglas de FR-022 y FR-023; el administrador no ve ni
  fija la contraseña resultante (con el riesgo aceptado y controlado de FR-027).
- **FR-033** (RF01, RF03 / CU-03): Ningún usuario ni dato DEBE eliminarse físicamente; desactivar es
  una baja lógica. Única excepción: los borradores de la ficha de atención (feature 003, FR-016).

**Auditoría y privacidad**

- **FR-034** (RF02 / CU-01; RF03 / CU-03): El sistema DEBE registrar los eventos de seguridad con
  fecha, hora, usuario afectado y autor: accesos correctos y fallidos, bloqueos, cierres de sesión,
  cambios y restablecimientos de contraseña, altas, ediciones y cambios de estado de usuarios, y
  aperturas de mensajes con enlace en la bandeja de correo simulada.
- **FR-034a** (RF03 / CU-03): El administrador DEBE poder consultar, desde el ícono "historial" de
  cada fila de la tabla de usuarios, los eventos de seguridad de ese usuario ordenados del más
  reciente al más antiguo y paginados. Los eventos son de solo lectura: nadie puede editarlos ni
  eliminarlos.
- **FR-035** (RF02 / CU-01; RNF03, RNF05): Las contraseñas NO DEBEN mostrarse, enviarse por correo
  ni quedar registradas en texto legible en ninguna parte del sistema.

**Datos de demostración**

- **FR-036** (RF01 / CU-03; `requisitos.md` §8, RNF05): El sistema DEBE poder cargarse con datos de
  demostración ficticios: 1 administrador, 4 médicos (uno por cada especialidad con cita: Medicina
  General, Odontología, Psicología y Psicopedagogía, Nutrición y Dietética), 10 estudiantes de
  distintas escuelas profesionales y las 5 especialidades de la sección 8 de `requisitos.md`,
  incluido el Tópico de Urgencias como especialidad informativa sin cita.
- **FR-036a** (RF01 / CU-03; RNF05): Los datos y las cuentas de demostración solo DEBEN cargarse en
  los entornos local y de demostración; una instancia de producción NO DEBE contener cuentas con
  credenciales conocidas o publicadas.

### Entidades clave (Key Entities)

- **Usuario**: cuenta de acceso de una persona. Atributos: correo institucional (único), contraseña
  protegida, rol (uno solo), estado (Activo, Suspendido, Inactivo) con el motivo y la fecha del
  último cambio, nombres, apellidos, DNI (único), teléfono de contacto, fecha de creación, contador
  de intentos fallidos y fin del bloqueo temporal. Se especializa en Estudiante, Médico o
  Administrador según su rol.
- **Estudiante**: datos del usuario con rol Estudiante: código de estudiante (único) y escuela
  profesional. En features posteriores tendrá citas e historial clínico.
- **Medico**: datos del usuario con rol Médico: número de colegiatura CMP (único) y una especialidad.
- **Administrador**: datos del usuario con rol Administrador: cargo dentro de la DBU.
- **Especialidad**: servicio de salud de la DBU. Atributos: nombre, descripción, días y horario de
  atención informativos, y si admite reserva de citas (el Tópico de Urgencias no). Una especialidad
  tiene varios médicos.
- **Sesion**: acceso vigente de un usuario autenticado. Atributos: usuario, fecha de inicio, última
  actividad, fecha de caducidad y si fue cerrada o revocada.
- **EnlaceAcceso**: autorización de un solo uso para fijar una contraseña. Atributos: usuario, tipo
  (activación, válido 72 horas; o restablecimiento, válido 30 minutos), fecha de emisión, caducidad,
  fecha de uso y si fue reemplazado.
- **PreferenciaNotificacion**: elección del usuario de recibir o no aviso por correo para cada tipo de
  notificación.
- **CorreoSimulado**: mensaje de correo que el sistema habría enviado cuando el envío real no está
  habilitado. Atributos: destinatario, asunto, contenido, fecha. Solo lo consulta el administrador.
- **EventoSeguridad**: registro de auditoría de un evento de seguridad o administrativo. Atributos:
  tipo, fecha y hora, usuario afectado, autor y detalle no sensible.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: Un usuario con credenciales válidas llega a la página de inicio de su rol en menos de
  30 segundos desde que abre la pantalla de inicio de sesión.
- **SC-002**: El 100 % de las funciones restringidas probadas con cada rol no autorizado y sin sesión
  devuelven acceso denegado.
- **SC-003**: Tras 5 intentos fallidos, el 100 % de los intentos siguientes durante 15 minutos son
  rechazados, incluso con la contraseña correcta.
- **SC-004**: Después de cerrar sesión o de que el administrador suspenda la cuenta, el 100 % de los
  intentos de reutilizar esa sesión son rechazados.
- **SC-005**: El 100 % de los enlaces de activación y de restablecimiento se rechazan si ya se usaron,
  si superaron su vigencia (72 horas y 30 minutos, respectivamente) o si se emitió uno más reciente.
- **SC-006**: Un administrador crea un usuario nuevo en menos de 2 minutos y encuentra un usuario
  existente por DNI, código o apellido en menos de 10 segundos.
- **SC-007**: Con 15 000 usuarios registrados, los resultados de la búsqueda y del cambio de página
  se muestran en menos de 1 segundo.
- **SC-008**: Las pantallas de inicio de sesión, perfil y administración de usuarios se pueden usar
  de 375 px a 1440 px de ancho sin desplazamiento horizontal de la página.
- **SC-009**: El inicio de sesión, el cambio de contraseña y la creación de un usuario se completan
  solo con el teclado, con foco visible en todo momento y sin errores de contraste ni de etiquetas
  según WCAG 2.1 AA.
- **SC-010**: El panel "Accesos de Prueba" aparece en el 100 % de las cargas en los entornos local y
  de demostración (incluida la instancia pública del curso) y en ninguna en producción, donde además
  no existe ninguna cuenta de demostración.
- **SC-011**: Ninguna contraseña aparece en texto legible en los registros, la bandeja de correo
  simulada ni las respuestas del sistema.

## Supuestos (Assumptions)

- No hay registro público: solo el administrador crea usuarios. Los estudiantes reales vendrían del
  SGA, cuya integración está fuera de alcance.
- Cada usuario tiene exactamente un rol, y el rol no se cambia después de crear el usuario: si una
  persona cambia de rol, se desactiva su cuenta y se crea otra.
- La sesión caduca tras 8 horas de inactividad; el bloqueo por intentos fallidos dura 15 minutos y el
  enlace de restablecimiento caduca a los 30 minutos (confirmado en Clarificaciones).
- La instancia pública que se despliega para el curso es un entorno de demostración (FR-008): usa
  solo datos ficticios y muestra el panel "Accesos de Prueba" para que el docente pruebe los tres
  roles. El entorno de producción queda definido para una eventual operación real de la DBU.
- El envío real de correo no está habilitado por defecto: los correos quedan en la bandeja simulada
  visible para el administrador.
- "Suspendido" es una suspensión administrativa de la cuenta e impide ingresar; la suspensión de
  reservas por inasistencias (RN03, feature 004) es independiente y no impide ingresar.
- La pantalla de inicio de sesión se muestra sin la barra lateral ni la barra superior: en el
  prototipo `07-login.png` aparecen alrededor, pero es un artefacto de la maqueta.
- Las acciones de la tabla de usuarios en esta feature son editar, cambiar estado, enviar enlace de
  restablecimiento y ver historial de eventos de seguridad; el botón "Sincronizar SGA" queda fuera de
  alcance.
- El prototipo muestra una pestaña "Personal Bienestar" y un rol "Farmacéutica Jefe"; según
  `requisitos.md` solo existen los roles Estudiante, Médico y Administrador, y el personal de farmacia
  se registra como Administrador.
- Los nombres, correos, DNI y fotos que aparecen en los prototipos no se reutilizan: los datos de
  demostración son ficticios y los avatares usan iniciales (Ley 29733).
- El contenido de las páginas de los módulos de citas, atención clínica y gestión DBU lo entregan las
  features 002, 003 y 004.
