Objetivo: entregar la fase 2 del MVP (catálogo y clientes) sobre la fundación existente; la fase queda parcial por RF-022, RF-023 y el historial comercial con datos reales.

Branch: `feature/catalogo-clientes` (from `main` at foundation `cfc102d`).

Delivery strategy: `ask-on-risk`; runner: Node.js + npm workspaces + `node --test`.

## Specs

### S1 — Catálogo y clientes

Solicitud original: “Considera toda la documentacion (en el directorio docs) y el roadmap para implementar el modulo de: Catálogo y clientes”.

Alcance aprobado del plan: RF-010 a RF-021; RF-024 solo como contrato vacío `{ quotes: [], orders: [] }`. Fuera: RF-022, RF-023, MinIO/S3 remoto, inventario, costos, cotizaciones y pedidos.

### S2 — Diseño y documentación

Diseño en `docs/catalogo-clientes.design.md`; diccionario, ER y roadmap sincronizados; fase 2 parcial.

## Tasks

| ID | Spec | Route / Risk | Goal | Status |
|---|---|---|---|---|
| T1 | S2 | Inline; Risk: none (docs) | Diseño, diccionario, ER, roadmap y este documento. | Hecho |
| T2 | S1 | Inline; Risk: item 1 (migración), item 2 (permisos) | Schema Prisma, migración, permisos y seed. | Hecho |
| T3 | S1 | Inline; Risk: item 2 (API autorizada) | API de categorías, productos, variantes y auditoría. | Hecho |
| T4 | S1 | Inline; Risk: item 5 (multer/storage) | Puerto local de fotos, subida, descarga y borrado. | Hecho |
| T5 | S1 | Inline; Risk: item 2 | API de clientes e historial vacío. | Hecho |
| T6 | S1 | Inline; Risk: none | UI de panel para categorías, productos y clientes. | Hecho |
| T7 | S1–S2 | Inline; Risk: none | Pruebas, verificación en navegador, code review y cierre documental. | Hecho; code review Approve |

## Log

- L1 — Solicitud original: “Considera toda la documentacion (en el directorio docs) y el roadmap para implementar el modulo de: Catálogo y clientes”.
- L2 — 2026-12-03: Plan aprobado. Rama `feature/catalogo-clientes`. Decisiones: permisos catalog/customers, fotos locales, historial vacío, RF-022/023 fuera de fase.
- L3 — 2026-12-03: Implementados esquema, API, almacenamiento local, UI y pruebas. `npm test` 9/9 API + seed/shared verdes. Navegador: menú, listados, detalle de producto/cliente e historial vacío; mutaciones same-origin con CSRF verificadas. Roadmap en parcial.
