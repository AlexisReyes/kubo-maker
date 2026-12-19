Objetivo: sesión deslizante de 7 días, costo unitario en productos, edición de categorías y productos, y mover Impresoras y Mantenimiento a Producción.
Branch: `feat/session-cost-catalog-edit` (from `main`).
Delivery: ask-on-risk. Runner: `npm test` (shared/database/api) + `npm run verify`.

## Specs

- S1: "Incrementa el tiempo de inactividad en la aplicacion, actualmente tiene un logout configurado automaticamente despues de cierto tiempo." "Se necesita mantener la sesión activa aún cuando el usuario ha pasado horas sin entrar." Decisión del usuario: 7 días de inactividad con sesión deslizante.
- S2: "agrega una columna de costo unitario para los productos, se podrá asignar desde el calculo de precios así como se actualiza el precio de venta actualmente."
- S3: "Incluye esta columna de costo en el listado de productos."
- S4: "Agrega edicion de: Categorias. se podrá modificar el Nombre y Descripción."
- S5: "Productos. se podrá modificar nombre, descripcion, categoria, precio, costo."
- S6: "Mueve las siguientes opciones y permisos: Mantenimiento e Impresoras deberán aparecer ahora en Producción. con sus permisos ajustados." Decisión del usuario: Impresoras utiliza `production.*`.
- Asunción: el costo unitario vive solo a nivel producto. Si el cálculo es de una variante, el diálogo solo actualiza el precio.

## Tasks

- T1 — S1 — inline — done — sesión 7 días, renovación de cookie, tests y docs
- T2 — S2,S3 — inline — done — unit_cost + calculador + listado
- T3 — S4,S5 — inline — done — edición de categorías y productos
- T4 — S6 — inline — done — menú y permisos de Impresoras/Mantenimiento
- T5 — all — inline — done — verify, build y code-review

## Log

- L1 — 2026-12-18. User request: Incrementa el tiempo de inactividad en la aplicacion, actualmente tiene un logout configurado automaticamente despues de cierto tiempo. Se necesita mantener la sesión activa aún cuando el usuario ha pasado horas sin entrar. agrega esta funcionalidad. agrega una columna de costo unitario para los productos, se podrá asignar desde el calculo de precios así como se actualiza el precio de venta actualmente. Incluye esta columna de costo en el listado de productos. Agrega edicion de: Categorias. se podrá modificar el Nombre y Descripción. Productos. se podrá modificar nombre, descripcion, categoria, precio, costo. Mueve las siguientes opciones y permisos: Mantenimiento e Impresoras deberán aparecer ahora en Producción. con sus permisos ajustados.
- L2 — 2026-12-18. User decisions: 7 días de inactividad; Impresoras utiliza production.*.
- L3 — 2026-12-18. Better Auth 1.7.29 instalado: `getSession` acepta `query.disableRefresh` y no renueva cookie ni BD cuando está activo.
- L4 — 2026-12-18. T1 GREEN: `security-policy.test.mjs` 8/8; `auth.test.mjs` 8/8. API `/auth/me` no mueve `expiresAt` cuando quedan 5 días. Riesgo: ítem 2 (sesión).
- L5 — 2026-12-18. T2 RED: `unitCost` ausente en la respuesta. GREEN: `catalog.test.mjs` 2/2; `inventory-costs.test.mjs` 1/1. Riesgo: ítem 1 (migración aditiva `unit_cost`).
- L6 — 2026-12-18. T3: PATCH de categoría y producto ya existía; tests nuevos pasaron sin cambio de API. UI de edición agregada. `catalog.test.mjs` 3/3. Typecheck web OK. Riesgo: ninguno.
- L7 — 2026-12-18. T4 RED: Producción recibía 403 al editar impresoras. GREEN: `inventory-costs.test.mjs` 2/2, `maintenance.test.mjs` 1/1, `production-quality.test.mjs` 2/2. Riesgo: ítem 2 (permisos).
- L8 — 2026-12-18. T5: `npm run typecheck`, `npm test` (14+45+3+22) y `npm run build` pasaron. `npm run lint` falla solo por SVG no rastreados en `assets/`. Code-review: approve. Semgrep no instalado. `npm audit` reporta avisos previos de Prisma/Nest, sin cambio de lockfile.
