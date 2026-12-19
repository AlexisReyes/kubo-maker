# Diseño técnico: inventario y costos

**Estado:** parcial. Lotes, movimientos, consumo FIFO, impresoras, configuración versionada y cálculos con snapshot están verificados. El descuento al iniciar un trabajo lo cierra la fase 5 (`docs/produccion-calidad.design.md`).

**Alcance:** tercera entrega de `docs/roadmap.md` (RF-025 a RF-054).

**Riesgo:** alto por la migración nueva y por el bloqueo transaccional del consumo FIFO.

## Decisiones de diseño

| Decisión | Propuesta | Motivo |
|---|---|---|
| Modelo físico | El diccionario manda. El ER se actualiza para separar electricidad, mantenimiento y depreciación. | El roadmap pide reconciliar el diagrama antes de implementar costos. |
| Márgenes | Tabla `margin_overrides` por categoría, producto o variante. Gana el más específico. | RF-048 no tenía campos. El roadmap pide completar el modelo en esta fase. |
| Precio sugerido | Columna `suggested_price` en producto y variante. `sale_price` no se escribe desde costos. | RF-051 actualiza el sugerido; RF-052 conserva el precio de venta. |
| Receta | `cost_profiles` guarda impresora, horas, materiales y adicionales del último cálculo guardado. | Permite recalcular cuando cambian tarifas o márgenes. |
| FIFO de cotización | El cálculo valora gramos con desperdicio y no descuenta existencia. | El descuento real es otra operación. |
| Consumo | `POST /api/v1/inventory/consumptions` descuenta los gramos capturados, sin volver a aplicar desperdicio. | Los consumos se capturan manualmente. La fila del material se bloquea antes de leer las bobinas. El arranque de un trabajo reutiliza el mismo FIFO dentro de su transacción y escribe `material_consumptions`. |
| Historial | Movimientos, configuraciones, márgenes y cálculos son inmutables en la base. | Una corrección es un movimiento nuevo; una tarifa nueva es otra fila. |
| Impresoras | El alta y la edición usan `production.manage`. El listado acepta `production.read` o `costs.read`, porque el cálculo de costos necesita las impresoras. | El menú de Impresoras y Mantenimiento vive en Producción. |
| Cotizaciones | `quote_item_id` recibe FK en la fase 4 al crear `quote_items`. | El cálculo de cotización se enlaza al enviar. |
| Redondeo | Mitad hacia arriba a pesos enteros, múltiplos de 5 o múltiplos de 10. | RF-050 no define el empate. Queda explícito en las pruebas. |
| Porcentajes | `10` significa 10%, no `0.10`. El margen debe ser menor que 100. | El desperdicio del material, incluso cero, reemplaza al global. |

## Permisos

| Permiso | Administrador | Ventas | Producción |
|---|---|---|---|
| `inventory.read` | sí | sí | sí |
| `inventory.manage` | sí | no | sí |
| `costs.read` | sí | sí | sí |
| `costs.calculate` | sí | sí | no |
| `costs.manage` | sí | no | no |
| `production.read` | sí | sí | sí |
| `production.manage` | sí | no | sí |

Quien administra también puede consultar. Los permisos anteriores no se retiran. `GET /api/v1/costs/printers` acepta `production.read` o `costs.read`. Crear y editar impresoras exige `production.manage`.

## Fórmulas

- Gramos con desperdicio = gramos × (1 + porcentaje / 100), redondeados a 4 decimales.
- Costo del lote por gramo = costo de compra / peso inicial.
- El consumo usa primero el lote con `received_at` más antiguo y, en empate, `created_at` e `id`.
- Energía = kW × horas de impresión × tarifa por kWh.
- Mantenimiento = costo por hora de la impresora × horas de impresión.
- Depreciación por hora = (adquisición − residual) / vida útil, solo si los tres datos existen y el residual no supera la adquisición.
- Mano de obra = tarifa × horas manuales.
- Cada componente se redondea a centavos y se suma una sola vez.
- Precio sugerido = costo total / (1 − margen / 100), y después se redondea.

## API

Prefijo `/api/v1`.

- Materiales, lotes y existencias.
- `POST /inventory/consumptions` y `POST /inventory/adjustments`.
- `GET /inventory/stock` y `GET /inventory/movements`.
- Impresoras, `POST /costs/settings`, márgenes y `POST /costs/calculations`.

No hay borrado de movimientos, lotes, configuraciones ni cálculos. Las mutaciones quedan en auditoría.

## Verificación

- Motor: ejemplo de tres bobinas del diagrama, redondeo, margen y depreciación.
- API: permisos, FIFO de 1,500 g, dos consumos concurrentes del mismo lote, snapshot que no cambia al subir la tarifa, precio de venta intacto y rechazos de base por historia mutable o existencia negativa.
