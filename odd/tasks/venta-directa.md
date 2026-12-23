Objetivo: agregar venta directa sin cotización previa según el plan aprobado.

Branch: `main`. Delivery strategy: `ask-on-risk`. Runner: `npm test` / `npm run lint` / `npm run typecheck` / `npm run build`.

## Specs

### S1 — Formulario y partidas

- En **Pedidos** aparece el botón **Venta directa**, que abre `/panel/orders/new`.
- El formulario pide cliente (con alta rápida), partidas, situación de la venta y pago.
- **Partidas:** producto del catálogo o concepto libre con descripción y precio. El concepto libre no exige receta de costo, a diferencia de las cotizaciones.
- **Sin descuentos en este formulario:** se captura el precio realmente cobrado en cada partida.

### S2 — Situación

- **Ya entregada:** el pedido se crea como `COMPLETED`. No aparece en Producción ni en Entregas, no mueve inventario y no pide dirección. El pago es obligatorio.
- **Pendiente:** se crea como `OPEN` y sigue el flujo actual. Pide los datos de entrega y el pago es opcional.

### S3 — Pago y panel

- **Pago:** efectivo, transferencia o tarjeta, con importe, fecha real de cobro, referencia y notas. Puede ser parcial. Los pagos siguientes, incluso con otro método, se registran desde el detalle del pedido.
- El ingreso cuenta en el panel según la fecha de cobro (`paidAt`), no según el día de captura.
- "Pedidos pendientes" incluye también los `COMPLETED` con saldo.

### S4 — API y datos

```
{
  customerId, status: "OPEN" | "COMPLETED",
  items: [{ productId, variantId, description, quantity, unitPrice }],
  delivery: { deliveryName, deliveryPhone, deliveryAddress } | null,
  payment: { paymentMethod, amount, paidAt, reference, notes } | null
}
```

- `POST /orders` valida, exige permisos, una transacción única y auditoría. Máximo 50 partidas.
- Migración que solo quita el `NOT NULL` de `orders.delivery_address`. No modifica datos.
- Agregar `ORDER_STATUS_COMPLETED` a `ORDER_STATUSES`.

### S5 — Permisos y fuera de alcance

- **Permisos:** no se crea uno nuevo. Se exige `quotes.manage`, que hoy ya permite crear pedidos al convertir, y además `payments.manage` si se incluye un pago. El botón requiere ambos; Administrador y Ventas ya los tienen.
- **Fuera de alcance:** importación masiva, edición o cancelación de pedidos, y cambiar un pedido de `OPEN` a `COMPLETED` después de crearlo. Los pagos son inmutables, así que un importe mal capturado no se puede editar.

### S6 — Verificación

- Pruebas primero en `apps/api/test/commerce.test.mjs` y `apps/api/test/dashboard.test.mjs`.
- Las pruebas actuales de cotización, conversión y pagos deben seguir pasando sin cambios.
- `npm run verify` y `npm run build`, con la base de datos de Compose activa.
- Recorrido en navegador de ambas situaciones y revisión final con el subagente `code-review`.

## Tasks

- T1 S4 schema domain-schema inline done
- T2 S6 api-tests inline done (RED: POST /orders 404)
- T3 S4 shared-api-logic inline done
- T4 S4 direct-order-api inline done
- T5 S3 dashboard-balance inline done
- T6 S1 S2 S3 web-form inline done
- T7 S1 S3 web-detail inline done
- T8 docs inline done
- T9 S6 verify-review inline done

## Log

### L1

Venta directa sin cotización previa

Implement the plan as specified, it is attached for your reference. Do NOT edit the plan file itself.

To-do's from the plan have already been created. Do not create them again. Mark them as in_progress as you work, starting with the first one. Don't stop until you have completed all the to-dos.

### L2

Assumption: `delivery_name` stays NOT NULL. A `COMPLETED` sale stores the customer name and leaves `delivery_address` null.

### L3

Verification: `npm run verify` and `npm run build` passed. Browser created `PED-000004` as `COMPLETED` without an address and `PED-000005` as `OPEN` with delivery data. Code review approved the change. Follow-up tests cover `payments.manage` and that a custom direct line does not add a cost calculation.
