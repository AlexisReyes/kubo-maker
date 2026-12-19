# Diseño técnico: producción y calidad

**Estado:** verificada en local sobre inventario, costos y pedidos. La fase cierra RF-081 a RF-099. Quedan fuera el inventario de productos terminados, las entregas y el mantenimiento avanzado de impresoras.

**Alcance:** quinta entrega de `docs/roadmap.md`.

**Riesgo:** alto por migración nueva y por el arranque que reutiliza el bloqueo FIFO de inventario.

## Decisiones de diseño

| Decisión | Propuesta | Motivo |
|---|---|---|
| Modelo físico | El diccionario manda. Se añaden folio, cierre, eventos, `replaces_job_id` e impresora opcional. | El ER era incompleto; el roadmap pide reconciliar antes de implementar. |
| Impresoras | El alta, la edición y el mantenimiento viven en Producción. El listado también lo usa el cálculo de costos. | El menú y los permisos de impresoras pasan a `production.*`. |
| Una orden por pedido | Un pedido `OPEN` tiene como máximo una `production_order`. | Evita duplicar el taller sin cancelación formal. |
| Trabajos | Un trabajo `PENDING` por partida al crear la orden. Sin cantidad en el trabajo. | El diccionario no modela cantidad; la reimpresión es otro trabajo. |
| Reimpresión | `replaces_job_id` apunta al trabajo fallido o rechazado. Misma partida y misma orden. | RF-093 y regla 7. |
| Impresora | `printer_id` nulo hasta asignar. Asignar → `SCHEDULED`. Reasignar solo antes de iniciar. | RF-085. |
| Inicio | Exige horas estimadas y al menos un material con gramos. Misma transacción: bloqueo del trabajo, FIFO, movimientos, `material_consumptions` y evento. | Reglas 4–6; diseño de inventario. |
| Pausas | No descuentan material de nuevo. | Regla 6. |
| Cancelar | Solo antes de iniciar (`PENDING` / `SCHEDULED`). | Tras consumir, la salida es terminar o fallar. |
| Tiempos | `started_at` es el primer inicio. `actual_hours` se captura al terminar y se puede corregir hasta la calidad. Efectivo y transcurrido se calculan al consultar. | RF-090–RF-092 y RF-087. |
| Calidad | Un `quality_check` inmutable por trabajo `FINISHED`: `APPROVED` o `REJECTED`. | RF-095–RF-097. |
| Listo para entrega | Indicador derivado por partida: hay un trabajo terminado y aprobado. La fase 6 ingresa la cantidad de la partida una sola vez al aprobar. | RF-097 y fase 6. |
| Cierre | Todos los trabajos cerrados y cada partida con uno aprobado → `CLOSED`, `closed_at`, `closed_by`. | RF-098. |
| Folios | `OF-000001` vía `document_sequences` clave `production_orders`. | Misma estrategia que COT/PED. |
| Permisos | `production.read` (Admin, Ventas, Producción); `production.manage` (Admin, Producción). | Ventas consulta; el taller opera. |
| Pedidos para el taller | Listado operativo sin precios ni pagos. | Producción no recibe `orders.read`. |

## Permisos

| Permiso | Administrador | Ventas | Producción |
|---|---|---|---|
| `production.read` | sí | sí | sí |
| `production.manage` | sí | no | sí |

Quien administra también puede consultar. Los permisos anteriores no se retiran. La calidad y la administración de impresoras usan `production.manage`. Ventas consulta impresoras y mantenimiento con `production.read`, sin editarlas.

## Estados del trabajo

`PENDING` → `SCHEDULED` → `IN_PRODUCTION` ⇄ `PAUSED` → `FINISHED` | `FAILED`.

`PENDING` / `SCHEDULED` → `CANCELLED`.

Orden: `OPEN` al crear; `CLOSED` al cerrar.

## API

Prefijo `/api/v1`.

- `GET /production/orders`, `POST /production/orders`, `GET /production/orders/:id`, `POST /production/orders/:id/close`
- `GET /production/jobs?bucket=pending|in_production|finished`
- `GET /production/eligible-orders` — pedidos `OPEN` sin orden de fabricación
- Mutaciones de trabajo: asignar impresora, iniciar, pausar, reanudar, terminar, fallar, cancelar, reimprimir, corregir horas reales
- `POST /quality/checks`

Cada mutación escribe `audit_logs`. Consumos, eventos y calidad son solo de alta. El `POST /inventory/consumptions` manual no cambia de contrato.

## Verificación

- Shared: transiciones, tiempos con pausa, cierre y partida rechazada que no queda lista.
- Seed: `production.read` / `production.manage` y secuencia `production_orders`.
- API: permisos, un trabajo por partida, folio, impresora inactiva, arranque que consume una sola vez, falta de existencia, pausa sin segundo consumo, fallo y reimpresión, rechazo que impide el cierre, cierre feliz y arranques concurrentes.
- Navegador: crear orden, asignar, iniciar, pausar, terminar y calidad con rol Producción.

## Referencias

- Roadmap fase 5: `docs/roadmap.md`
- Requisitos: RF-081 a RF-099 y reglas 4–8 en `docs/base.md`
- Diccionario: sección Producción
- Inventario: `docs/inventario-costos.design.md` (consumo al iniciar)
