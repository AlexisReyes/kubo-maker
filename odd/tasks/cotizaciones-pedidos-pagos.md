Objetivo: entregar la fase 4 (cotizaciones, pedidos y pagos) según `docs/cotizaciones-pedidos-pagos.design.md` y el plan aprobado; cerrar RF-055–RF-080 más RF-022/023 y historial real de RF-024.

Branch: `feature/cotizaciones-pedidos-pagos` (created from `main` at `c9bf32c`).

Delivery strategy: `ask-on-risk`; forecast aproximado 1,200–2,000 líneas authored; runner: `npm test` / `npm run lint` / `npm run typecheck` + flujo en navegador.

## Specs

### S1 — Criterio de fase 4

Solicitud original: “Considera toda la documentacion (en el directorio docs) y el roadmap para implementar el modulo de: Cotizaciones, pedidos y pagos”.

Criterio de `docs/roadmap.md`: “Cotizaciones y PDF, conversión a pedido, descuentos, pagos manuales y saldo derivado de pagos funcionan de extremo a extremo.”

### S2 — Requisitos comerciales

- “Creación de cotizaciones para productos de catálogo.”
- “Creación de cotizaciones personalizadas desde cero.”
- “Registro de descripción, materiales, cantidades y tiempos estimados para trabajos personalizados.”
- “Utilización del mismo motor de costos para productos de catálogo y personalizados.”
- “Registro de costos adicionales específicos de cada trabajo.”
- “Cálculo automático del costo y precio sugerido.”
- “Posibilidad de establecer manualmente el precio final ofrecido.”
- “Generación de cotizaciones en PDF.”
- “Descarga del PDF para envío manual por WhatsApp o correo.”
- “Estados de cotización: borrador, enviada, aceptada, rechazada y vencida.”
- “Conversión de cotizaciones aceptadas en pedidos.”
- “Registro de vigencia de cotizaciones.”
- “Conservación de los parámetros y resultados de costos asociados a cada cotización.”
- “Registro de pedidos y asociación con clientes.”
- “Consulta de pedidos y sus estados.”

### S3 — Pagos y descuentos

- “Registro de pagos manuales.”
- “Métodos de pago: efectivo, transferencia bancaria y tarjeta.”
- “Registro de anticipos y pagos parciales.”
- “Soporte para pagos mixtos.”
- “Cálculo automático del saldo pendiente.”
- “Registro de fecha, importe y usuario responsable del pago.”
- “Conservación del historial de pagos por pedido.”
- “Descuentos manuales por porcentaje o importe fijo.”
- “Descuentos aplicables por producto o pedido.”
- “Restricción de descuentos según permisos.”
- “Registro del descuento aplicado y motivo opcional.”

### S4 — Dirección e historial de cliente

- “Captura de dirección necesaria para cada pedido.”
- “Conservación de la dirección histórica asociada al pedido.”
- “Consulta de pedidos y cotizaciones asociados a un cliente.”

### S5 — Decisiones de diseño aprobadas en el plan

Pedidos solo desde cotización aceptada; saldo derivado; dirección en el pedido; descuentos por partida/documento sin prorrateo; folios `COT-/PED-`; PDF local con `pdfkit`; zona `KUBO_BUSINESS_TIMEZONE`; costos en borrador sin persistir y snapshot al enviar; permisos comerciales para Administrador y Ventas.

## Tasks

| ID | Spec | Route / Risk | Goal | Status / commit |
|---|---|---|---|---|
| T1 | S1–S5 | Inline; Risk: none (docs) | Diseño, diccionario, ER, roadmap, tracker y rama. | Hecho |
| T2 | S5 | Inline; Risk: item 1 (migración), item 2 (permisos) | Schema, migración, secuencias, triggers, permisos, motor shared de totales. | Hecho |
| T3 | S2, S5 | Inline; Risk: item 3 (costos compartidos) | API de cotizaciones: borrador, preview, estados, vigencia, snapshot. | Hecho |
| T4 | S2–S4 | Inline; Risk: item 5 (`pdfkit`), item 2 (pagos) | PDF, conversión, historial cliente, pagos y saldo. | Hecho |
| T5 | S1–S4 | Inline; Risk: none | UI Comercial: cotizaciones, pedidos, historial. | Hecho |
| T6 | S1 | Inline; Risk: item 5 | Verificación: tests, lint, typecheck, navegador, code review. | Hecho |

No se tocará `.atl/`. Sin push ni PR.

## Log

- L1 — Solicitud original: “Considera toda la documentacion (en el directorio docs) y el roadmap para implementar el modulo de: Cotizaciones, pedidos y pagos”.
- L2 — 2026-12-03: Plan aprobado e implementación iniciada en `feature/cotizaciones-pedidos-pagos` desde `c9bf32c`.
- L3 — 2026-12-03: Migración, permisos, shared commerce, API quotes/orders/payments, PDF local, UI Comercial y historial real. `npm test`, lint y typecheck en verde. Flujo de navegador: borrador → SENT + PDF → ACCEPTED → PEDIDO → pagos mixtos → historial del cliente.
- L4 — 2026-12-03: Code review encontró bloqueantes: carrera en pagos concurrentes y PDF con flag `wx` dentro de la TX. Corregido con `FOR UPDATE` en pedidos al pagar, transición de cotización con bloqueo de fila, y `putReplace` del PDF fuera de la TX. Re-verificación de API/lint/typecheck en verde.
- L5 — 2026-12-03: Re-review aprobó el diff. `npm test` / lint / typecheck en verde; SAST no disponible. Nits abiertos (no bloquean): mapear P2002 en convert, `payments.read` sin ruta propia, fallo de PDF post-commit.
