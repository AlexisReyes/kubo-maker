Objetivo: fuente de prospección y total vendido en clientes; ordenamiento en clientes y materiales; mejoras al calculador (eliminar líneas, actualizar precio de venta, impresora por defecto, redondeo hacia arriba).
Branch: `feature/clientes-orden-precios` (from `main`).
Delivery: ask-on-risk. Runner: `npm test` (shared/database/api) + `npm run verify`.

## Specs

- S1: Redondeos del precio sugerido siempre hacia arriba (nunca hacia abajo). Ejemplo: 42 con múltiplos de 5 → 45. Exactos se quedan. INTEGER también techo.
- S2: Captura de fuente de prospección del cliente: Facebook, Whatsapp, Instagram, Personal, Otro.
- S3: Columna en el listado de clientes con cuánto se le ha vendido (suma de `Order.total`).
- S4: Ordenar clientes por nombre y por cantidad vendida.
- S5: Ordenar materiales por Existencia, costo por gramo y Valor.
- S6: En calcular precio, botón para eliminar línea de material y de costo adicional.
- S7: Botón para actualizar el precio del producto según el sugerido; confirma con precio editable; aplica de hoy en adelante (no altera cotizaciones/pedidos pasados).
- S8: Sugerir por defecto la impresora si solo hay una en existencia y activa.

## Tasks

- T1 — S1 — inline — done — e0703c3 — ceilToStep + tests
- T2 — S2 — inline — done — 066148e — migration + shared constants
- T3 — S2,S3 — inline — done — 066148e — API customers + tests
- T4 — S2,S3,S4 — inline — done — 066148e — customers UI + sort
- T5 — S5 — inline — done — 4299ea7 — materials sort
- T6 — S6,S7,S8 — inline — done — 4299ea7 / 2b321d9 — cost calculator + target freeze
- T7 — all — inline — done — verify pass; code-review approved after fix

## Log

- L1 — 2026-12-11. User request: Agrega los siguientes cambios: Catalogo de Clientes (fuente de prospección; columna vendido); ordenamiento clientes (nombre, cantidad vendida) y materiales (existencia, costo/g, valor); cálculo de precios (eliminar línea material/costo; actualizar precio con confirmación editable; impresora por defecto si una activa; redondeo siempre hacia arriba). Vendido = Order.total.
- L2 — 2026-12-11. Implemented S1–S8. Migration `20261212010000_customer_prospecting_source` applied. Shared ceil rounding tests green. API suite 19/19 pass pending full verify/review.
- L3 — 2026-12-11. `npm run verify` green (shared 44, database 3, api 19). Code review requested changes: freeze product/variant with calculation result. Fixed in `2b321d9`.
