# Diseño técnico: cotizaciones, pedidos y pagos

**Estado:** en curso sobre la fundación, el catálogo y los costos. La fase cierra RF-055 a RF-080, RF-022, RF-023 y el historial real de RF-024. Queda fuera la cancelación formal y la producción. La venta directa se agregó después.

**Alcance:** cuarta entrega de `docs/roadmap.md`.

**Riesgo:** alto por migración nueva, permisos comerciales, camino compartido de costos, folios con bloqueo de fila y dependencia `pdfkit`.

## Decisiones de diseño

| Decisión | Propuesta | Motivo |
|---|---|---|
| Origen del pedido | Conversión de cotización `ACCEPTED` o venta directa. `orders.quote_id` nullable con índice único parcial. | La venta directa no inventa una cotización. |
| Saldo | Derivado: `total − suma(payments.amount)`. Sin columna `balance`. | El diccionario manda sobre el ER. |
| Dirección | Fotografía en el pedido: nombre, teléfono y JSONB. En una venta ya entregada (`COMPLETED`) la dirección puede ser nula. | Cierra RF-022 y RF-023 sin catálogo de direcciones. |
| Descuentos | Por partida y por documento; porcentaje o importe fijo. `10` = 10%. El de documento no se prorratea. | Completa el vacío del modelo para RF-077–RF-080. |
| Folios | `COT-000001` / `PED-000001` vía `document_sequences` con `FOR UPDATE`. | Decisión abierta del roadmap; evita colisiones. |
| PDF | `pdfkit` en `KUBO_STORAGE_DIR/documents/quotes/{id}.pdf` al pasar a `SENT`. | Misma restricción local que las fotos; sin S3. |
| Zona | `KUBO_BUSINESS_TIMEZONE` (default documentado `America/Mexico_City`). UTC en base. | Vigencia y fechas impresas usan el calendario del negocio. |
| Costos en borrador | Vista previa sin persistir. Al enviar se inserta `cost_calculations` con FK a `quote_items`. | Los cálculos son inmutables; no se actualizan. |
| Trazabilidad | `audit_logs` + pagos inmutables. Sin tabla de historial de estado. | Producción ya tiene la suya para la fase 5. |
| Pedido | Estado `OPEN` o `COMPLETED`. Cobertura de pago derivada: `UNPAID` / `PARTIAL` / `PAID`. | Cancelación formal fuera del MVP. `COMPLETED` no entra a producción ni a entregas. |

## Permisos

| Permiso | Administrador | Ventas | Producción |
|---|---|---|---|
| `quotes.read` | sí | sí | no |
| `quotes.manage` | sí | sí | no |
| `orders.read` | sí | sí | no |
| `payments.read` | sí | sí | no |
| `payments.manage` | sí | sí | no |
| `discounts.apply` | sí | sí | no |

Quien administra también puede consultar. Los permisos anteriores no se retiran.

## Modelo de datos de la fase

- `document_sequences`: clave (`quotes`, `orders`), `next_value`.
- `quotes`: folio, cliente, usuario, estado, subtotal, descuento de documento, total, vigencia, notas, `pdf_storage_key`.
- `quote_items`: producto/variante opcionales, descripción, cantidad, precio unitario, descuento de partida, `line_total`, `is_custom`, `cost_input`, snapshots comerciales.
- `orders` / `order_items`: fotografía comercial y dirección de entrega; `quote_id` único cuando no es nulo.
- `payments`: método, importe, fecha, usuario, referencia; inmutable.
- FK `cost_calculations.quote_item_id` → `quote_items`.

## API

Prefijo `/api/v1`.

- Cotizaciones: listar, crear, detalle, reemplazar borrador, transición de estado, PDF, convertir.
- Pedidos: listar, detalle y `POST /orders` para venta directa con pagos, pagado, saldo y cobertura.
- `POST /payments`.
- Historial de cliente con cotizaciones y pedidos reales.

## Verificación

- Shared: totales, descuentos y cobertura de pago.
- Seed: permisos comerciales en Administrador y Ventas.
- API: estados, vencimiento, PDF, snapshot, conversión única, pagos parciales/mixtos, sobrepago, historial, folios concurrentes.
- Navegador: borrador → envío → PDF → aceptación → pedido → dos pagos → historial del cliente.
- Venta directa: pedido `COMPLETED` con pago y pedido `OPEN` con datos de entrega.

## Referencias

- Roadmap fase 4: `docs/roadmap.md`
- Requisitos: RF-055 a RF-080, RF-022 a RF-024 en `docs/base.md`
- Diccionario: secciones Cotizaciones, Pedidos y Pagos
