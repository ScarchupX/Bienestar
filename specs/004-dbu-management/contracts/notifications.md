# Notificaciones (cualquier rol, solo las propias)

| Método y ruta | Entrada | Respuesta | Errores | FR |
|---|---|---|---|---|
| `GET /me/notifications` | `page` | `{ unread, items: [{ id, type, title, message, createdAt, readAt }], meta: { page, pageSize, total, totalPages } }` | — | FR-012 |
| `POST /me/notifications/:id/read` | — | 204 | 404 (ajena o inexistente) | FR-012 |
| `POST /me/notifications/read-all` | — | 204 | — | FR-012 |

`title` y `message` los arma el servidor a partir de `type` y `data`. La campana consulta cada 60
segundos y al recuperar el foco (SC-004).

Las alertas `email_failed` llegan por esta misma bandeja a los administradores (FR-014).
