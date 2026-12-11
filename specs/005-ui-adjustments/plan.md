# Plan de implementación: Ajustes de interfaz y asistente virtual

**Rama**: `005-ui-adjustments` | **Fecha**: 2026-12-10 | **Spec**: [spec.md](./spec.md)

## Resumen

Cuatro cambios de interfaz sobre funciones que ya existen y una función nueva. La reserva se parte en
tres pantallas, el panel del administrador en siete páginas, la agenda del médico pasa a un calendario
semanal y dos accesos del estudiante se enlazan. El asistente virtual usa Workers AI detrás de un
puerto, con un adaptador simulado por defecto. Decisiones en [research.md](./research.md).

## Contexto técnico

**Lenguaje**: TypeScript estricto
**Dependencias**: Hono, React 19, React Router, TanStack Query, Drizzle, Zod, Tailwind. **Ninguna nueva.**
**Servicio nuevo**: Workers AI (binding `ai`), modelo `@cf/google/gemma-4-26b-a4b-it`
**Almacenamiento**: D1; una tabla nueva (`uso_asistente`, migración 0009)
**Pruebas**: Vitest (proyectos `worker` y `ui`); la IA real nunca se llama desde las pruebas
**Plataforma**: un Cloudflare Worker (API + SPA)
**Rendimiento**: 95 % de respuestas del asistente en menos de 10 s; agenda en menos de 2,5 s
**Restricciones**: plan gratuito (10 000 neuronas/día ≈ 450 preguntas; 10 ms de CPU y 50 consultas D1
por petición); 375–1440 px; WCAG 2.1 AA
**Alcance**: unas 10 pantallas tocadas, 1 endpoint nuevo, 1 endpoint cambiado

## Control de la constitución

| Principio | Cumple | Cómo |
|---|---|---|
| I. Guiado por especificaciones | Sí | Spec aprobada el 2026-12-10; RF25 y CU-19 añadidos a `requisitos.md` |
| II. Idioma | Sí | Interfaz y documentos en español; código en inglés |
| III. Plataforma Cloudflare | Sí | Workers AI es de Cloudflare y gratuito; puerto con adaptador simulado por defecto |
| IV. Privacidad | Sí | Solo estudiantes; sin acceso a datos de usuarios; bloqueo de datos personales en el servidor; no se guarda ni registra el texto |
| V. Reglas en el servidor | Sí | Límite diario atómico y con `CHECK`; validación con esquema compartido |
| VI. Diseño y accesibilidad | Sí | Solo tokens; verificación visual como tarea. Calendario y asistente no tienen prototipo: siguen `diseno-ui.md` |
| VII. Calidad | Sí | Pruebas del endpoint (incluida autorización) y de cada pantalla cambiada |
| VIII. Simplicidad | Sí | Sin dependencias nuevas; se reutilizan los componentes actuales |
| IX. Git | Sí | Rama propia y PR |

Revisado de nuevo tras el diseño: sin violaciones.

## Estructura

```text
specs/005-ui-adjustments/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md
├── assistant-test-questions.md
├── contracts/  (assistant.openapi.yaml, agenda-week.openapi.yaml, ui-routes.md)
└── tasks.md    (lo crea /speckit-tasks)
```

Código (✚ nuevo, ✎ cambia):

```text
src/shared/
  assistant.ts ✚            límites, detección de datos personales
  schemas/assistant.ts ✚
  roles.ts ✎                menú del administrador e inicio por rol
  clinical.ts ✎             AgendaWeek con horarios
  errors.ts ✎               3 errores nuevos
src/worker/
  assistant/ ✚              puerto, adaptador simulado, adaptador Workers AI, información oficial
  routes/me-assistant.ts ✚
  services/assistant-usage.ts ✚
  services/agenda.ts ✎      semana con horarios
  db/schema.ts ✎, env.ts ✎, app.ts ✎
src/react-app/
  pages/BookingPage.tsx ✎, pages/booking/ ✎✚
  pages/AgendaPage.tsx ✎, components/AgendaCalendar.tsx ✚
  pages/AdminPanelPage.tsx ✎, pages/admin/*Section.tsx ✎ (título h1)
  pages/StudentHome.tsx ✎, pages/HomePage.tsx ✎
  components/AssistantWidget.tsx ✚, api/assistant.ts ✚
  router.tsx ✎, layout/ProtectedLayout.tsx ✎, layout/Sidebar.tsx ✎, layout/menuIcons.tsx ✎
migrations/0009_*.sql ✚
wrangler.jsonc ✎ (binding `ai`, ASSISTANT_ENABLED), vite.config.ts ✎ (modo simulado en desarrollo),
vitest.config.ts ✎, README.md ✎
tests/worker/, tests/ui/ ✎✚
```

**Decisión de estructura**: la misma del proyecto; no se crean capas nuevas salvo la carpeta
`worker/assistant/`, paralela a `worker/email/`.

## Orden de entrega

Cada historia se puede entregar sola: 1) reserva por pasos, 2) accesos del estudiante, 3) páginas del
administrador, 4) calendario, 5) asistente.

## Riesgos

| Riesgo | Qué se hace |
|---|---|
| El modelo responde mal o inventa | Se miden las 25 preguntas antes de unir; hay un modelo de reserva (research R1) |
| El cupo gratuito se agota | Límite de 20 por estudiante y mensaje de "no disponible" |
| El binding de IA rompe el CI o el arranque local | `remoteBindings: false` en Vite y Vitest (research R2) |
| El calendario no cabe en celular | Una columna por debajo de 768 px y verificación a 375 px |

## Seguimiento de complejidad

Sin violaciones que justificar.
