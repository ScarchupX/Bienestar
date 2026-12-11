# Contrato de pantallas (feature 005)

## Menú y rutas del administrador (FR-007 a FR-011)

Todas solo para el rol `admin`.

| Opción del menú | Ruta | Contenido | Dirección antigua que redirige |
|---|---|---|---|
| Panel Administrativo (inicio) | `/admin` | Encabezado y 4 indicadores | — |
| Usuarios | `/admin/usuarios` | Gestión de usuarios | `/admin#usuarios` |
| Horarios de Atención | `/admin/horarios` | Gestión de horarios | `/admin#horarios` |
| Correo Simulado | `/admin/correo` | Bandeja simulada | `/admin#correo-simulado` |
| Penalidades | `/admin/penalidades` | Control de penalidades | `/admin#penalidades` |
| Farmacia | `/admin/farmacia` | Farmacia e inventario; admite `?alertas=1` | `/admin?alertas=1#farmacia` |
| Reportes | `/admin/reportes` | Reportes | `/admin#reportes` |
| Mi Perfil | `/perfil` | Sin cambios | — |

`/inicio` redirige a `/admin` para el administrador. La respuesta de sesión devuelve
`homePath: "/admin"` para ese rol.

## Reserva por pasos (`/horarios`; FR-001 a FR-005)

| Paso | Muestra | Botones | Para avanzar |
|---|---|---|---|
| 1 Especialidad & Médico | Dos listas vacías al empezar, lugar y ficha del médico | Continuar | Especialidad y médico elegidos |
| 2 Fecha & Horario | Cupos del mes, calendario, horarios | Atrás, Continuar | Un horario elegido |
| 3 Confirmación & Ticket | Resumen, motivo, reglamento; luego el código y el ticket | Atrás, Confirmar Cita Médica, Limpiar Selección | Reglamento aceptado |

"Limpiar Selección" borra horario, motivo y aceptación y vuelve al paso 2. "Hacer otra reserva"
vuelve al paso 1 vacío. El aviso de urgencias se ve en los tres pasos; el de suspensión, desde que hay
un médico elegido.

## Calendario del médico (`/agenda`; FR-012 a FR-015)

- 768 px o más: tabla con 6 días y las filas de hora; flechas por semana.
- Menos de 768 px: una columna (el día elegido); flechas por día.
- Selector de fecha, "Hoy" y "Pacientes en espera" se conservan.
- Un domingo se muestra como el lunes siguiente; las flechas por día saltan el domingo.
- Cada celda dice en texto "Libre", "Cerrado", "Sin atención" o el nombre y estado; una cita es un
  botón que abre su detalle con las acciones.
- En celular, un día sin horarios dice "Sin horarios este día".

## Asistente (FR-016, FR-020)

Botón "Asistente" fijo abajo a la derecha, solo para estudiantes, oculto al imprimir. Abre una ventana
con el aviso de uso, la conversación, un campo de 300 caracteres y "Enviar". Escape la cierra y el foco
vuelve al botón.
