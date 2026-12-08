# Enmienda 1.1.0 (aplicada el 2026-12-08, PR #4)

Va en un Pull Request que modifique **solo** `.specify/memory/constitution.md`, con
`/speckit.constitution`, y la aprueban los analistas (sección Gobernanza).

**Texto actual** (principio IX):

> - El despliegue a producción DEBE ocurrir automáticamente al hacer merge en `main`,
>   incluidas las migraciones de D1; no hay despliegues manuales a producción salvo el
>   primer aprovisionamiento.

**Texto propuesto** (se añade a continuación):

> - Hasta la Fase 3 (primer despliegue), el despliegue automático no es exigible. El CI mínimo
>   (`npm run check` en cada PR) rige desde la feature 003.

**Motivo**: agilizar la implementación; todavía no hay entorno de producción aprovisionado.

**Versión**: 1.1.0, fecha 2026-12-08.
