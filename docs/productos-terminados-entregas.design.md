# Diseño técnico: productos terminados y entregas

**Estado:** verificada en local. Sexta entrega de `docs/roadmap.md`. Cierra RF-100 a RF-110 sobre producción y pedidos ya entregados.

**Riesgo:** alto por la migración, los permisos nuevos y el bloqueo de filas al mover existencia.

## Decisiones de diseño

| Decisión | Propuesta | Motivo |
|---|---|---|
| Modelo | Un registro de movimientos. No hay una fila de existencia editable. | El diccionario ya proponía movimientos; el ER de existencias quedaba corto y sin artículos de entrega. |
| Mixto | `order_item_id` presente aparta la cantidad para esa partida. `order_item_id` nulo es existencia libre del producto y la variante. | Opción aprobada: lo producido queda apartado y el catálogo cuenta en la existencia general. |
| Personalizados | Una partida sin producto solo tiene existencia apartada. No consume existencia libre. | No tiene SKU al que sumar. |
| Entrada | Al aprobar calidad, un `IN_QUALITY` por partida con `order_item.quantity`. Un índice único parcial impide otro ingreso de esa partida. Una migración de datos ingresa las partidas que ya estaban aprobadas. Una captura `IN_MANUAL` suma existencia libre de un producto Propio, sin pedido. | El trabajo no tiene cantidad y una partida puede tener varios trabajos. El inventario de mostrador no nace de un pedido. |
| Rechazo | Un rechazo no crea movimiento. Una partida con trabajos y ninguno aprobado no se puede entregar. | “Un producto rechazado en calidad no puede entregarse.” |
| Sin trabajos | Una partida de catálogo sin trabajos sí puede salir de la existencia libre. | RF-100: disponible para venta, no solo para el pedido que la fabricó. |
| Salida | Primero lo apartado de la partida y después la existencia libre de la misma variante. | Otro pedido no puede llevarse unidades ya apartadas. |
| Tope | La cantidad no puede superar lo que falta por entregar ni lo disponible. La operación es una transacción. | RF-103 y la regla de no entregar de más. |
| Saldo | No se consulta el saldo del pedido. | “Los pedidos pueden entregarse con saldo pendiente.” |
| Entrega | Se registra ya `DELIVERED`, con fecha, usuario responsable, tipo `LOCAL` o `OWN_COURIER`, notas e ítems. | RF-105 a RF-107 y RF-110. No hay un estado pendiente que mueva existencia a medias. |
| Cancelación y ajustes | La cancelación sigue fuera. La captura manual sí crea existencia libre. | La política de cancelación sigue abierta. |
| Material | Una entrada manual descuenta `weightG` del perfil × cantidad, sin merma. Usa el perfil de la variante si existe; si no, el del producto. | El perfil ya guarda el gramaje de fabricación. |
| Permisos | `finished_inventory.read` para los tres roles. `finished_inventory.manage` para Administrador y Producción. `deliveries.read` para los tres. `deliveries.manage` para Administrador y Ventas. | El taller consulta y captura; ventas entrega. |

## Existencia

`disponible(partida) = apartado(partida) + libre(producto, variante)`.

`libre` solo existe cuando el movimiento no trae `order_item_id` y sí trae producto. La calidad sigue apartando. `POST /finished-inventory/receipts` crea `IN_MANUAL` libre para productos `STANDARD`. El listado de productos muestra la suma libre del producto y sus variantes.

## API

Prefijo `/api/v1`.

- `GET /finished-inventory` — existencias distintas de cero, apartadas y libres.
- `GET /finished-inventory/movements` — historial, con `productId` u `orderItemId` opcionales.
- `POST /finished-inventory/receipts` — entrada manual. Exige `productId`, `quantity` entera y, si aplica, `variantId` y `notes`.
- `GET /deliveries/ready` — pedidos `OPEN` con alguna partida entregable y cantidad pendiente.
- `GET /deliveries`, `GET /deliveries/:id`, `POST /deliveries`.

`POST /deliveries` exige `orderId`, `deliveryType` (`LOCAL` o `OWN_COURIER`) e `items[]` con `orderItemId` y `quantity`. El responsable es el usuario autenticado. Bloquea el pedido, los productos y las partidas, en ese orden y por id, antes de leer la existencia.

`POST /quality/checks` con `APPROVED` escribe el ingreso en la misma transacción. `REJECTED` no escribe nada.

## Permisos

| Permiso | Administrador | Ventas | Producción |
|---|---|---|---|
| `finished_inventory.read` | sí | sí | sí |
| `finished_inventory.manage` | sí | no | sí |
| `deliveries.read` | sí | sí | sí |
| `deliveries.manage` | sí | sí | no |

Hay que volver a ejecutar el seed para asignarlos en una base que ya existía.
