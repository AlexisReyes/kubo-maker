Objetivo: entregar la fase 6, productos terminados y entregas (RF-100–RF-110), con inventario mixto y entregas que no superan lo pedido ni lo disponible.

Branch: `feature/productos-terminados-entregas`.

Delivery strategy: `ask-on-risk`; forecast ~1,600–2,200 líneas authored; runner: `npm test` (shared, database, api) y verificación en navegador de Terminados y Entregas.

## Specs

### S1 — Alcance

Solicitud: “Adelante”, sobre el plan de la fase 6 y esta opción:

“(Recomendado) Mixto: lo producido para un pedido queda apartado para esa partida; los productos de catálogo cuentan en la existencia general por variante. Cubre RF-100 y las partidas personalizadas, a cambio de algo más de lógica.”

Requisitos fuente (`docs/base.md`):

- “Registro de productos terminados disponibles para venta.”
- “Entrada de productos terminados al inventario después de aprobar calidad.”
- “Consulta de existencias disponibles.”
- “Registro de salidas por entrega.”
- “Consulta del historial básico de entradas y salidas.”
- “Registro de entregas asociadas a pedidos.”
- “Modalidades de entrega local o mediante repartidor propio.”
- “Registro de fecha, responsable y estado de entrega.”
- “Consulta de pedidos listos para entrega.”
- “Posibilidad de entregar pedidos con saldo pendiente.”
- “Conservación del historial de entrega.”
- “Un producto rechazado en calidad no puede entregarse.”
- “Los pedidos pueden entregarse con saldo pendiente.”

Regla de entrada aceptada: un solo movimiento de entrada por partida, con `order_item.quantity`, porque el trabajo no guarda cantidad.

Fuera de alcance: liberar lo apartado al cancelar un pedido, ajustes manuales de existencia, venta directa, proveedor real de RF-008, HTTPS real y el cron de respaldos.

### S2 — Documentos

Diseño en `docs/productos-terminados-entregas.design.md`. ER y diccionario alineados al modelo mixto. El roadmap marca la fase en curso y solo la cierra con evidencia.

## Tasks

| ID | Spec | Route / Risk | Goal | Status |
|---|---|---|---|---|
| T1 | S2 | Inline; Risk: none | Diseño, ER, diccionario y roadmap | done; docs commit |
| T2 | S1 | Inline; Risk: none | Reglas shared de existencia, entrada y entrega | done; `8fc33cb`; shared tests 35 pass |
| T3 | S1 | Inline; Risk: item 1 (migración) + item 2 (permisos) | Schema, migración y seed | done; `aa96113`; seed test pass; backfill `20261204030100` |
| T4 | S1 | Inline; Risk: item 1 + item 4 (bloqueo) | Entrada al aprobar y consulta de existencia | done; `ab08bba` |
| T5 | S1 | Inline; Risk: item 2 + item 4 | API de entregas | done; `ab08bba`; deliveries.test pass, including the concurrent shipment |
| T6 | S1 | Inline; Risk: item 6 (la web no tiene pruebas) | UI Terminados y Entregas | done; `10685f9`; navegador: Terminados mostró PED-000002 apartado 1.0000 y Entregas lo registró como repartidor propio |
| T7 | S1–S2 | Inline; Risk: item 1 | Pruebas y cierre del roadmap | done; `npm test` exit 0 |

## Log

### L1

User: “Analiza el docs/roadmap.md y planea los ajustes que faltan por implementar”.

### L2

User eligió: “(Recomendado) Mixto: lo producido para un pedido queda apartado para esa partida; los productos de catálogo cuentan en la existencia general por variante. Cubre RF-100 y las partidas personalizadas, a cambio de algo más de lógica.”

### L3

User: “Adelante”.

### L4

Observed: `npm test` exit 0 (shared 35, database seed and backup, api suite). Browser on `http://localhost:3000`: Terminados showed reserved `PED-000002 · UI Product` `1.0000`; Entregas registered it as `Repartidor propio` and the ready list became empty. The order had no payment recorded in that flow. A temporary verification user was removed after reassigning the delivery.
