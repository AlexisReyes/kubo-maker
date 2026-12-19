Objetivo: capturar entrada física de producto terminado Propio como existencia libre, descontar material según el perfil de costo, y mostrar existencia en el listado de productos.

Branch: `cursor/cf45bd`.

Delivery strategy: `ask-on-risk`; forecast ~900–1,400 líneas authored; runner: `npm test` (shared, database, api).

## Specs

### S1 — Captura

Solicitud original: “Agrega una captura de Inventario terminado para productos.

Puedo agregar una entrada de inventario fisico de productos terminados (generalmente de tipo propio). serán productos que no son personalizados y no requieren un pedido previo. si no que puedo estár generando constantemente para tener inventario para futuras ventas.

Deberá de mostrarse la existencia de productos en el listado de productos.”

Decisiones confirmadas:

- “Sí, descontar gramos según el perfil de costo del producto x cantidad”
- “Solo productos tipo Propio (Recomendado)”

Reglas: solo `STANDARD` activo; variante opcional del mismo producto y activa; cantidad entera positiva; existencia libre (`orderItemId` nulo); tipo `IN_MANUAL`; gramos = `weightG` del perfil × cantidad, sin merma; perfil de variante si existe, si no el del producto; sin perfil o sin materiales → `cost_profile_required`; material insuficiente → error de costeo existente, sin escrituras parciales.

### S2 — Existencia en productos

“Deberá de mostrarse la existencia de productos en el listado de productos.” Suma de existencia libre del producto y sus variantes; “—” para Personalizado.

### S3 — Permisos y migración

Nuevo permiso `finished_inventory.manage` para Administrador y Producción. Migración: CHECK de tipos con `IN_MANUAL`, CHECK de entrada manual libre, columna `notes`.

## Tasks

| ID | Spec | Route / Risk | Goal | Status |
|---|---|---|---|---|
| T1 | S1 | Inline; Risk: none | Shared: `IN_MANUAL`, `planManualReceipt`, permiso | done; shared finished-goods 7 pass |
| T2 | S3 | Inline; Risk: item 1 + item 2 | Schema, migración, seed | done; database tests 3 pass |
| T3 | S1 | Inline; Risk: item 2 + item 4 | API `POST /finished-inventory/receipts` | done; `finished-receipts.test.mjs` 3 pass |
| T4 | S1–S2 | Inline; Risk: item 6 | UI Terminados y listado de productos | done; web typecheck pass |
| T5 | S1–S3 | Inline; Risk: none | Docs de diseño y diccionario | done |

## Log

### L1

User: “Agrega una captura de Inventario terminado para productos.

Puedo agregar una entrada de inventario fisico de productos terminados (generalmente de tipo propio). serán productos que no son personalizados y no requieren un pedido previo. si no que puedo estár generando constantemente para tener inventario para futuras ventas.

Deberá de mostrarse la existencia de productos en el listado de productos.”

### L2

User eligió: “Sí, descontar gramos según el perfil de costo del producto x cantidad” y “Solo productos tipo Propio (Recomendado)”.

### L3

User: “Implement the plan as specified”.

### L4

Observed RED: shared tests failed because `FINISHED_MOVEMENT_IN_MANUAL` was missing. After T1, `finished-goods.test.mjs` 7 pass.

### L5

Compose de este worktree no puede publicar `127.0.0.1:5433` porque el contenedor `kubo-maker-db-1` del proyecto principal ya lo ocupa. Las pruebas se ejecutaron con `COMPOSE_PROJECT_NAME=kubo-maker` para `docker compose exec` contra esa instancia, creando bases dedicadas.

### L6

`npm test`: shared 47 pass, database 3 pass, api 24 pass. `npm run typecheck` pasó. `npm run build` pasó con `BETTER_AUTH_SECRET` exportado. `npm run verify` falló en lint por los SVG no rastreados `assets/kubo.svg` y `assets/kubo-horizontal.svg` (el mismo fallo ocurre en el checkout principal). El código del cambio no introdujo errores de lint.

### L7

La revisión independiente bloqueó el orden de locks: el costeo bloquea materiales y después producto o variante. `receive` ahora bloquea materiales, luego producto, luego variante, y relee el perfil. Si el perfil pide un material no bloqueado, responde `inventory_busy`. Prueba de variante: perfil de 4 g × 2 consume 8 g. `finished-receipts.test.mjs` 3 pass.
