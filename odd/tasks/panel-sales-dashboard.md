Objetivo: dashboard en `/panel` con ventas, gastos (bobinas PURCHASE + egresos operativos), utilidad y listados cortos condicionados por permiso.

Branch: `feature/panel-sales-dashboard` (from `main` at `5612072`).

Delivery strategy: `ask-on-risk`. Forecast aproximado 1,200–1,600 líneas authored. Runner: `npm test`, `npm run lint`, `npm run typecheck`, y el flujo del panel en el navegador. Sin push ni PR.

## Specs

### S1 — Definiciones

- **Ventas:** suma de `payments.amount` agrupada por día de `paid_at` (calendario de negocio).
- **Gastos:** suma de (1) costo de bobinas en movimientos `PURCHASE` / lotes recibidos ese día, más (2) egresos operativos nuevos (empaques, etiquetas, pintura, pegamento, herramientas, membresías y otros).
- **Utilidad real:** ventas − gastos del mismo periodo.
- Periodo de la gráfica: últimos **30 días**.
- Umbrales fijos: material bajo si quedan **< 500 g**; producto terminado bajo si la existencia **libre** es **< 2**; mantenimientos próximos = estado `SOON` u `OVERDUE`.

### S2 — Egresos operativos

Nueva tabla `operating_expenses`:

- `id`, `category` (`PACKAGING` | `LABELS` | `PAINT` | `GLUE` | `TOOLS` | `MEMBERSHIP` | `OTHER`), `description`, `amount`, `spent_at`, `user_id`, `created_at`
- Migración Prisma + diccionario breve.

API:

- `GET /api/v1/expenses?from&to&limit` — `payments.read` (misma gente que ve el dinero).
- `POST /api/v1/expenses` — `payments.manage`, con auditoría.
- Categorías y validación en shared.

UI mínima: en el dashboard, modal **Registrar gasto** (solo con `payments.manage`) para capturar categoría, descripción, importe y fecha. Sin pantalla aparte en esta entrega.

### S3 — API del dashboard

`GET /api/v1/dashboard` en un módulo Nest nuevo. Cada bloque se llena solo si el usuario tiene el permiso; si no, ese bloque va vacío/`null`.

| Bloque | Fuente | Permiso |
|---|---|---|
| series + totales ventas/gastos/utilidad | payments + PURCHASE + operating_expenses | `payments.read` |
| pedidos pendientes | pedidos `OPEN` con saldo > 0 (pagos vs total), top 10 | `orders.read` |
| mantenimientos próximos | mismas reglas que mantenimiento, top 10 | `production.read` |
| materiales bajos | stock agregado < 500 g, top 10 | `inventory.read` |
| stock terminado bajo | posiciones libres < 2, top 10 | `finished_inventory.read` |

Respuesta incluye `metrics` (totales del periodo), `series` (puntos diarios `{ date, sales, expenses, profit }`) y los cuatro `lists`.

### S4 — UI del panel

Reemplazar el texto vacío de `apps/web/src/app/panel/page.tsx` por un dashboard cliente/servidor:

1. Fila de tarjetas: Ventas, Gastos, Utilidad, Pedidos pendientes, Mantenimientos próximos, Materiales bajos, Stock bajo (números concisos; ocultar tarjeta sin permiso).
2. Gráfica de líneas/área con **recharts** (nueva dependencia en `@kubo-maker/web`): ventas, gastos y utilidad en el tiempo.
3. Cuatro listados simples (tabla corta o lista): folio/cliente/saldo; impresora/tarea/estado; material/gramos; producto/cantidad. Enlaces a `/panel/orders/...`, `/panel/maintenance`, `/panel/materials/...`, `/panel/finished` cuando aplique.
4. Botón **Registrar gasto** cuando haya `payments.manage`.

### S5 — Pruebas

- Shared: categorías de gasto y umbrales.
- API: un pago y una compra de bobina + un egreso operativo generan la serie y la utilidad; listados respetan umbrales; sin permiso el bloque correspondiente no expone datos.

## Tasks

| ID | Spec | Route / Risk | Goal | Status / commit |
|---|---|---|---|---|
| T1 | S1, S2, S5 | Inline. Risk: none | Categorías, umbrales y serie diaria en shared, con prueba. | Hecho. `82903d7`. |
| T2 | S2 | Inline. Risk: item 1 (migración nueva, no altera filas existentes) | Tabla `operating_expenses`, migración y diccionario. | Hecho. `3880267`. |
| T3 | S2, S5 | Inline. Risk: item 2 (permisos `payments.read` / `payments.manage`) | GET/POST `/api/v1/expenses` con auditoría. Sin permisos nuevos. | Hecho. `676134a`. |
| T4 | S1, S3, S5 | Inline. Risk: item 2 (bloques según permiso) | GET `/api/v1/dashboard` y prueba de serie, umbrales y omisión. | Hecho. `676134a`. |
| T5 | S4 | Inline. Risk: item 5 (dependencia `recharts` 3) | Panel: tarjetas, gráfica, listados y modal. | Hecho. `0f5fa93`. |

## Log

- L4 — 2026-12-08. Revisión del diff sin bloqueos. `npm test`, `npx biome lint .` y `npm run typecheck` en verde. Semgrep no está instalado. La existencia libre sigue fuera de lo apartado: un recibo de calidad siempre lleva `order_item_id`. Commits: `3880267` (db), `82903d7` (shared), `676134a` (api, 906 líneas porque la prueba cubre serie, auditoría, umbrales y permisos juntos), `0f5fa93` (web). Sin push. Al publicar, `ask-on-risk` pregunta si se parte la cadena.
- L2 — 2026-12-08. El costo de la bobina está en `material_lots.purchase_cost` del lote con movimiento `PURCHASE`, agrupado por `received_at` en el calendario de negocio. No se suman movimiento y lote por separado. La existencia libre sigue `stockPositions`: hoy un `IN_QUALITY` exige `order_item_id`, así que el listado de stock bajo solo incluye posiciones con `orderItemId` nulo. Un apartado de 1 no entra. No hay permisos nuevos.
- L3 — 2026-12-08. `npm test` en verde: shared 43, database 3, api 19, incluido el caso del dashboard. Biome de los archivos tocados y typecheck de shared, api y web en verde. El panel autenticado muestra tarjetas (ventas, gastos, utilidad negativa, conteos), listados y el contenedor de la gráfica. El alta `POST /api/v1/expenses` respondió 201 y el gasto de verificación se eliminó.
- L1 — 2026-12-08. Solicitud original:

Dashboard del panel. Ventas = suma de `payments.amount` por día de `paid_at` (calendario de negocio). Gastos = costo de bobinas en movimientos `PURCHASE` / lotes recibidos ese día, más egresos operativos (`PACKAGING` | `LABELS` | `PAINT` | `GLUE` | `TOOLS` | `MEMBERSHIP` | `OTHER`). Utilidad = ventas − gastos. Gráfica de 30 días. Material bajo < 500 g. Producto terminado bajo si la existencia libre es < 2. Mantenimientos próximos = `SOON` u `OVERDUE`. Tabla `operating_expenses`. `GET /api/v1/expenses?from&to&limit` con `payments.read`. `POST /api/v1/expenses` con `payments.manage` y auditoría. `GET /api/v1/dashboard` con bloques nulos sin permiso. UI en `/panel` con tarjetas, recharts, cuatro listados y modal Registrar gasto.
