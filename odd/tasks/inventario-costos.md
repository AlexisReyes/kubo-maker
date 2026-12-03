# Inventario y costos

Objetivo: entregar la fase 3 del roadmap (RF-025 a RF-054) con FIFO, impresoras, costos versionados y snapshots reproducibles.
Rama: `feature/inventario-costos`. Entrega: ask-on-risk. Pruebas: `node --test` sobre `@kubo-maker/shared`, `@kubo-maker/database` y `@kubo-maker/api`.

## Specs

- S1. Roadmap, fase 3: "Lotes y movimientos de material, consumo FIFO, impresoras, configuración de costos versionada y cálculos/snapshots reproducibles."
- S2. RF-032: "Descuento de material al iniciar cada trabajo de impresión." El descuento automático espera la fase de producción; la operación FIFO queda disponible.
- S3. RF-052: el precio de venta no se actualiza al recalcular costos. El precio sugerido sí, cuando el cálculo se guarda sobre un producto o una variante.
- S4. El diccionario manda sobre el ER. Electricidad, mantenimiento y depreciación se guardan por separado. Los márgenes viven en `margin_overrides`.
- S5. El consumo concurrente del mismo material no puede dejar existencia negativa.

## Tasks

- T1. Motor decimal y FIFO. S1, S4, S5. inline. Cubierto por `packages/shared/test/costing.test.mjs`.
- T2. Migración, permisos y restricciones. S1, S4. inline. Riesgo: ítem 1, migración. Cubierto por la migración `20261203233000_inventory_costs` y `packages/database/test/seed.test.mjs`.
- T3. API de materiales, inventario y costos. S1, S2, S3, S5. inline. Riesgo: ítem 4, bloqueo FIFO. Cubierto por `apps/api/test/inventory-costs.test.mjs`.
- T4. Pantallas del panel. S1, S3. inline. Pendiente de verificación en el navegador.
- T5. Documentos de la fase. S1, S2, S4. inline. `docs/inventario-costos.design.md`, diccionario, diagrama y roadmap.

## Log

L1. Considera toda la documentacion (en el directorio docs) y el roadmap para implementar el modulo de: Inventario y costos

L2. 2026-12-03. El descuento automático al iniciar un trabajo no se cablea: los trabajos son de la fase 5. La fase queda Parcial, no Entregada.

L3. 2026-12-03. `npm run typecheck` y `npm run lint` pasan. El aviso de `<img>` en el detalle de producto ya existía. La suite completa pasó salvo el inventario, que veía bobinas de una corrida anterior; al truncar las tablas nuevas, `apps/api/test/inventory-costs.test.mjs` pasa. Las rutas del panel compilan y, sin sesión, redirigen a login.

L4. 2026-12-03. La revisión encontró que bloquear solo las bobinas existentes perdía gramos si la bobina se insertaba durante el consumo, y que el orden de bloqueo podía terminar en deadlock. El arreglo bloquea las filas de material por id antes de leer lotes. Un ajuste de un material inactivo ahora responde `material_inactive`.
