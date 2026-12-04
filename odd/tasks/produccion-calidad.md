Objetivo: entregar la fase 5 Producción y calidad (RF-081–RF-099) con órdenes de fabricación, trabajos, consumo FIFO al iniciar, historial y calidad; sin inventario terminado ni entregas.

Branch: `feature/produccion-calidad`.

Delivery strategy: `ask-on-risk`; forecast ~1,200–1,800 líneas authored; runner: `npm test` (shared + database + api) y verificación en navegador del taller.

## Specs

### S1 — Alcance de fase 5

Solicitud original: “Considera toda la documentacion (en el directorio docs) y el roadmap para implementar el modulo de: Producción y calidad” e implementar el plan aprobado.

Requisitos fuente (`docs/base.md` RF-081–RF-099 y reglas 4–8):

- “Registro y administración de impresoras.” (alta ya en fase 3; esta fase asigna)
- “Creación de órdenes de fabricación vinculadas a pedidos.”
- “Soporte para órdenes con múltiples productos y trabajos independientes.”
- “Asignación manual de trabajos a impresoras.”
- “Registro de tiempos estimados de impresión a partir de Bambu Studio.”
- “Registro manual de horas de uso de impresoras.”
- “Estados de trabajos: pendiente, programado, en producción, pausado, terminado, fallido y cancelado.”
- “Registro de transiciones de estado, usuario y fecha/hora.”
- “Registro de inicio y finalización de trabajos.”
- “Registro de pausas y reanudaciones.”
- “Cálculo de tiempo efectivo y tiempo transcurrido.”
- “Registro de fallas y posibilidad de generar un nuevo trabajo para reimpresión.”
- “Consulta del avance de producción por pedido y producto.”
- “Control básico de calidad con resultado aprobado o rechazado.”
- “Registro del responsable, fecha/hora y observaciones opcionales de calidad.”
- “Un producto rechazado no podrá pasar a listo para entrega.”
- “Cierre de orden de fabricación cuando todos los trabajos estén terminados y los productos aprobados.”
- “Consulta de trabajos pendientes, en producción y terminados.”
- “El inventario de materiales se descuenta al iniciar cada trabajo.”
- “Las pausas no generan un nuevo descuento de materiales.”
- “Los trabajos fallidos requieren un nuevo trabajo para reimpresión.”
- “Un producto rechazado en calidad no puede entregarse.”

Fuera de alcance: RF-100–RF-110, `printer_maintenance`, venta directa, cancelación formal de pedidos.

### S2 — Diseño y documentos

Diseño en `docs/produccion-calidad.design.md`; ER y diccionario alineados; roadmap en curso y entregado solo con evidencia.

## Tasks

| ID | Spec | Route / Risk | Goal | Status |
|---|---|---|---|---|
| T1 | S2 | Inline; Risk: none (docs) | Design doc, ER, diccionario, roadmap en curso | done |
| T2 | S1 | Inline; Risk: none (pure rules) | Reglas shared: estados, tiempos, cierre, folio OF- | done; shared tests green |
| T3 | S1 | Inline; Risk: item 1 (migración) | Schema Prisma + migración + seed permisos/secuencia | done; migrate deploy applied |
| T4 | S1 | Inline; Risk: item 1+2 (FIFO + permisos) | API production/quality | done; production-quality.test green |
| T5 | S1 | Inline; Risk: none | UI panel/production | done |
| T6 | S1–S2 | Inline; Risk: item 1 | Verificación tests + navegador + roadmap | done; browser OF-000001 CLOSED APPROVED |

## Log

### L1

User: “Considera toda la documentacion (en el directorio docs) y el roadmap para implementar el modulo de: Producción y calidad” then “Implement the plan as specified”.

### L2

Feature branch `feature/produccion-calidad` created. Implementation started with design docs.

### L3

Observed: shared production tests pass; seed + migration applied; API production-quality tests pass (consume once, reject blocks close, concurrent start); inventory FIFO still passes with KUBO_STORAGE_DIR; browser with Producción role created OF-000001, assigned, started (120 g / $24), paused, finished, approved, closed. Roadmap phase 5 marked verified in local.
