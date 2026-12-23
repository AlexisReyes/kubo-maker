# Kubo Maker
## Diccionario de datos — PostgreSQL

**Versión:** 0.1  
**Estado:** Propuesta técnica inicial  
**Motor:** PostgreSQL  
**ORM previsto:** Prisma  
**Identificadores:** UUID  
**Zona horaria:** UTC para almacenamiento; presentación en zona horaria configurada.

---

## 1. Convenciones generales

### Tipos de datos

| Tipo | Uso |
|---|---|
| UUID | Identificadores principales y relaciones |
| VARCHAR(n) | Textos de longitud limitada |
| TEXT | Descripciones y observaciones |
| INTEGER | Cantidades enteras |
| BOOLEAN | Valores verdadero/falso |
| NUMERIC(14,4) | Cantidades, pesos y costos |
| NUMERIC(14,2) | Importes monetarios |
| TIMESTAMPTZ | Fechas y horas |
| DATE | Fechas sin hora |
| JSONB | Parámetros históricos estructurados |

### Campos generales

Las tablas principales incluirán cuando corresponda:

- `id`: UUID, clave primaria.
- `created_at`: fecha de creación.
- `updated_at`: fecha de última modificación.
- `created_by`: usuario responsable.
- `is_active`: estado lógico para catálogos.

Los registros financieros e históricos no se eliminarán físicamente.

---

## 2. Usuarios y seguridad

### Tabla: roles

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| name | VARCHAR(50) | UNIQUE, NOT NULL |
| description | TEXT | NULL |
| created_at | TIMESTAMPTZ | NOT NULL |

Roles iniciales: Administrador, Ventas y Producción.

### Tabla: users

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| role_id | UUID | FK roles |
| name | VARCHAR(150) | NOT NULL |
| email | VARCHAR(255) | UNIQUE, NOT NULL |
| email_verified | BOOLEAN | DEFAULT TRUE |
| image | TEXT | NULL |
| active | BOOLEAN | DEFAULT TRUE |
| failed_attempts | INTEGER | DEFAULT 0 |
| locked_until | TIMESTAMPTZ | NULL |
| last_login_at | TIMESTAMPTZ | NULL |
| created_at | TIMESTAMPTZ | NOT NULL |
| updated_at | TIMESTAMPTZ | NOT NULL |

La contraseña ya no se guarda en `users`. `failed_attempts` vuelve a cero cuando el bloqueo expira y hay un nuevo intento, o cuando el acceso es correcto. El quinto intento fallido define `locked_until` a 15 minutos. Una cuenta inactiva no inicia sesión.

### Tabla: permissions

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| key | VARCHAR(100) | UNIQUE, NOT NULL |
| description | TEXT | NOT NULL |
| created_at | TIMESTAMPTZ | NOT NULL |

Permisos fundación: `users.manage` y `audit.read` (solo Administrador).

Permisos de catálogo y clientes: `catalog.read` (Administrador, Ventas, Producción), `catalog.manage` (Administrador), `customers.read` y `customers.manage` (Administrador y Ventas). Quien tiene `*.manage` también recibe el `*.read` correspondiente.

Permisos comerciales: `quotes.read`, `quotes.manage`, `orders.read`, `payments.read`, `payments.manage` y `discounts.apply` para Administrador y Ventas. Producción no los recibe.

### Tabla: role_permissions

| Campo | Tipo | Restricciones |
|---|---|---|
| role_id | UUID | PK, FK roles |
| permission_id | UUID | PK, FK permissions |

### Tabla: accounts

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| account_id | TEXT | NOT NULL |
| provider_id | TEXT | NOT NULL |
| user_id | UUID | FK users, NOT NULL |
| password | TEXT | NULL |
| access_token | TEXT | NULL |
| refresh_token | TEXT | NULL |
| id_token | TEXT | NULL |
| access_token_expires_at | TIMESTAMPTZ | NULL |
| refresh_token_expires_at | TIMESTAMPTZ | NULL |
| scope | TEXT | NULL |
| created_at | TIMESTAMPTZ | NOT NULL |
| updated_at | TIMESTAMPTZ | NOT NULL |

Las credenciales email/contraseña usan `provider_id = credential` y guardan el hash Argon2id en `password`.

### Tabla: sessions

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| user_id | UUID | FK users, NOT NULL |
| token | TEXT | UNIQUE, NOT NULL |
| expires_at | TIMESTAMPTZ | NOT NULL |
| ip_address | TEXT | NULL |
| user_agent | TEXT | NULL |
| created_at | TIMESTAMPTZ | NOT NULL |
| updated_at | TIMESTAMPTZ | NOT NULL |

La sesión de Better Auth vence a los 7 días de inactividad y se renueva con el uso desde el navegador, como máximo una vez al día. Revocar acceso elimina las filas de sesión del usuario.

### Tabla: verifications

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| identifier | TEXT | NOT NULL |
| value | TEXT | NOT NULL |
| expires_at | TIMESTAMPTZ | NOT NULL |
| created_at | TIMESTAMPTZ | NOT NULL |
| updated_at | TIMESTAMPTZ | NOT NULL |

Los tokens de recuperación usan el prefijo `reset-password:` y vencen a los 30 minutos. Emitir otro token, consumirlo, cambiar la contraseña o desactivar la cuenta elimina los tokens vigentes de esa cuenta.

### Tabla: audit_logs

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| user_id | UUID | FK users, NULL |
| action | VARCHAR(100) | NOT NULL |
| entity_type | VARCHAR(100) | NULL |
| entity_id | UUID | NULL |
| previous_data | JSONB | NULL |
| new_data | JSONB | NULL |
| created_at | TIMESTAMPTZ | NOT NULL |

`user_id`, `entity_type` y `entity_id` aceptan NULL para intentos sin una entidad autenticada. `previous_data` y `new_data` no incluyen contraseñas, cookies ni tokens.

---

## 3. Catálogo

### Tabla: categories

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| name | VARCHAR(100) | NOT NULL |
| description | TEXT | NULL |
| is_active | BOOLEAN | DEFAULT TRUE |
| low_stock_minimum | INTEGER | NULL, >= 0. Mínimo de stock libre para la alerta; NULL usa el general |
| created_at | TIMESTAMPTZ | NOT NULL |
| updated_at | TIMESTAMPTZ | NOT NULL |

El nombre es único sin distinguir mayúsculas (índice único sobre `lower(name)`).

### Tabla: products

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| category_id | UUID | FK categories, NOT NULL |
| name | VARCHAR(200) | NOT NULL |
| description | TEXT | NULL |
| characteristics | TEXT | NULL |
| sku | VARCHAR(100) | UNIQUE, NOT NULL |
| sale_price | NUMERIC(14,2) | NOT NULL, >= 0 |
| unit_cost | NUMERIC(14,2) | NULL, >= 0 |
| suggested_price | NUMERIC(14,2) | NULL, >= 0 |
| distributor_price | NUMERIC(14,2) | NULL, >= 0 |
| product_type | VARCHAR(30) | NOT NULL |
| is_active | BOOLEAN | DEFAULT TRUE |
| created_at | TIMESTAMPTZ | NOT NULL |
| updated_at | TIMESTAMPTZ | NOT NULL |

`product_type`: STANDARD o CUSTOM. `characteristics` cubre RF-015. `unit_cost` es el costo unitario del producto; puede asignarse a mano o desde el cálculo de precios. `suggested_price` lo escribe solo el cálculo de costos; no sustituye a `sale_price`. `distributor_price` es el precio ofrecido a distribuidores; solo aplica a productos `STANDARD` (Propio), por defecto igual a `sale_price` al crear y propuesto como `suggested_price` desde el cálculo de precios. En productos `CUSTOM` es NULL.

### Tabla: product_variants

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| product_id | UUID | FK products, NOT NULL |
| name | VARCHAR(150) | NOT NULL |
| sku | VARCHAR(100) | UNIQUE, NOT NULL |
| sale_price | NUMERIC(14,2) | NULL, >= 0 |
| suggested_price | NUMERIC(14,2) | NULL, >= 0 |
| distributor_price | NUMERIC(14,2) | NULL, >= 0 |
| is_active | BOOLEAN | DEFAULT TRUE |
| created_at | TIMESTAMPTZ | NOT NULL |
| updated_at | TIMESTAMPTZ | NOT NULL |

La variante puede tener precio propio. Si `sale_price` es NULL, el precio efectivo es el del producto. `distributor_price` sigue la misma herencia: si es NULL se usa el del producto; no se admite en variantes de productos `CUSTOM`. El servicio rechaza un SKU ya usado en `products`.

### Tabla: product_images

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| product_id | UUID | FK products, NOT NULL |
| variant_id | UUID | FK product_variants, NULL |
| storage_key | TEXT | NOT NULL |
| filename | VARCHAR(255) | NOT NULL |
| sort_order | INTEGER | DEFAULT 0 |
| created_at | TIMESTAMPTZ | NOT NULL |

Las fotografías se almacenan fuera de PostgreSQL en un directorio local (`KUBO_STORAGE_DIR`); la base conserva referencias relativas. Si `variant_id` está presente, la variante debe pertenecer al mismo producto.

---

## 4. Clientes

### Tabla: customers

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| name | VARCHAR(200) | NOT NULL |
| phone | VARCHAR(30) | NULL |
| email | VARCHAR(255) | NULL |
| notes | TEXT | NULL |
| is_active | BOOLEAN | DEFAULT TRUE |
| created_at | TIMESTAMPTZ | NOT NULL |
| updated_at | TIMESTAMPTZ | NOT NULL |

La dirección de entrega se conservará como fotografía histórica dentro del pedido, sin necesidad de implementar múltiples direcciones de cliente.

---

## 5. Inventario de materias primas

### Tabla: materials

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| name | VARCHAR(150) | NOT NULL |
| material_type | VARCHAR(50) | NOT NULL |
| brand | VARCHAR(100) | NULL |
| color | VARCHAR(100) | NULL |
| waste_percentage | NUMERIC(7,4) | NULL, >= 0 |
| is_active | BOOLEAN | DEFAULT TRUE |
| created_at | TIMESTAMPTZ | NOT NULL |
| updated_at | TIMESTAMPTZ | NOT NULL |

### Tabla: material_lots

Representa cada bobina o lote individual.

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| material_id | UUID | FK materials |
| lot_code | VARCHAR(100) | NULL |
| initial_weight_g | NUMERIC(14,4) | NOT NULL |
| remaining_weight_g | NUMERIC(14,4) | NOT NULL |
| purchase_cost | NUMERIC(14,2) | NOT NULL |
| received_at | TIMESTAMPTZ | NOT NULL |
| created_at | TIMESTAMPTZ | NOT NULL |

### Tabla: inventory_movements

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| material_id | UUID | FK materials |
| material_lot_id | UUID | FK material_lots |
| movement_type | VARCHAR(30) | NOT NULL |
| quantity_g | NUMERIC(14,4) | NOT NULL, > 0 |
| reference_type | VARCHAR(50) | NULL |
| reference_id | UUID | NULL |
| user_id | UUID | FK users |
| created_at | TIMESTAMPTZ | NOT NULL |
| notes | TEXT | NULL |

Tipos: `PURCHASE`, `CONSUMPTION`, `ADJUSTMENT_IN` y `ADJUSTMENT_OUT`. `quantity_g` es siempre positiva.

Los movimientos son transaccionales e inmutables: la base rechaza su actualización y su borrado. Una corrección se registra con un ajuste. El peso restante de la bobina no puede ser negativo ni superar el peso inicial, y el costo y la identidad del lote no se modifican.

---

## 6. Costos y precios

### Tabla: printers

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| name | VARCHAR(100) | NOT NULL |
| model | VARCHAR(100) | NULL |
| power_kw | NUMERIC(10,4) | NOT NULL |
| acquisition_cost | NUMERIC(14,2) | NULL |
| residual_value | NUMERIC(14,2) | NULL |
| useful_life_hours | NUMERIC(14,2) | NULL |
| maintenance_cost_per_hour | NUMERIC(14,4) | NULL |
| is_active | BOOLEAN | DEFAULT TRUE |
| created_at | TIMESTAMPTZ | NOT NULL |
| updated_at | TIMESTAMPTZ | NOT NULL |

La depreciación por hora es (adquisición − valor residual) / vida útil cuando los tres datos existen. Si falta uno, el componente vale cero. El mantenimiento por hora es el de la impresora; no hay un módulo de mantenimiento avanzado.

### Tabla: cost_settings

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| electricity_price_kwh | NUMERIC(14,4) | NOT NULL |
| labor_rate_hour | NUMERIC(14,4) | NOT NULL |
| global_waste_percentage | NUMERIC(7,4) | NOT NULL |
| default_margin | NUMERIC(7,4) | NOT NULL |
| rounding_mode | VARCHAR(20) | NOT NULL |
| effective_from | TIMESTAMPTZ | NOT NULL |
| created_at | TIMESTAMPTZ | NOT NULL |

Cada modificación genera una fila nueva. La base rechaza actualizar o borrar configuraciones.

`rounding_mode`: `INTEGER`, `MULTIPLE_OF_5` o `MULTIPLE_OF_10`. El margen debe ser menor que 100. Los porcentajes usan escala 0–100.

### Tabla: margin_overrides

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| scope_type | VARCHAR(20) | NOT NULL |
| category_id | UUID | FK categories, NULL |
| product_id | UUID | FK products, NULL |
| variant_id | UUID | FK product_variants, NULL |
| margin_percentage | NUMERIC(7,4) | NOT NULL, >= 0 y < 100 |
| effective_from | TIMESTAMPTZ | NOT NULL |
| created_at | TIMESTAMPTZ | NOT NULL |

`scope_type`: `CATEGORY`, `PRODUCT` o `VARIANT`. Exactamente una de las tres llaves corresponde al alcance. Cada cambio inserta una fila; no se edita la anterior. Al calcular, gana variante, luego producto, luego categoría y al final `cost_settings.default_margin`.

### Tabla: cost_profiles

Receta del último cálculo guardado para un producto o una variante. Sirve para actualizar el precio sugerido cuando cambian costos o márgenes.

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| product_id | UUID | FK products, NULL, UNIQUE |
| variant_id | UUID | FK product_variants, NULL, UNIQUE |
| printer_id | UUID | FK printers, NULL |
| print_hours | NUMERIC(14,4) | NOT NULL, >= 0 |
| labor_hours | NUMERIC(14,4) | NOT NULL, >= 0 |
| created_at | TIMESTAMPTZ | NOT NULL |
| updated_at | TIMESTAMPTZ | NOT NULL |

Exactamente uno de `product_id` o `variant_id`.

### Tabla: cost_profile_materials

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| cost_profile_id | UUID | FK cost_profiles |
| material_id | UUID | FK materials |
| weight_g | NUMERIC(14,4) | NOT NULL, > 0 |

### Tabla: cost_profile_additional_items

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| cost_profile_id | UUID | FK cost_profiles |
| description | VARCHAR(200) | NOT NULL |
| amount | NUMERIC(14,2) | NOT NULL, >= 0 |

### Tabla: cost_calculations

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| product_id | UUID | FK products, NULL |
| variant_id | UUID | FK product_variants, NULL |
| quote_item_id | UUID | FK quote_items, NULL |
| printer_id | UUID | FK printers, NULL |
| settings_snapshot | JSONB | NOT NULL |
| material_cost | NUMERIC(14,2) | NOT NULL |
| electricity_cost | NUMERIC(14,2) | NOT NULL |
| maintenance_cost | NUMERIC(14,2) | NOT NULL |
| depreciation_cost | NUMERIC(14,2) | NOT NULL |
| labor_cost | NUMERIC(14,2) | NOT NULL |
| additional_cost | NUMERIC(14,2) | NOT NULL |
| total_cost | NUMERIC(14,2) | NOT NULL |
| margin_percentage | NUMERIC(7,4) | NOT NULL |
| suggested_price | NUMERIC(14,2) | NOT NULL |
| created_at | TIMESTAMPTZ | NOT NULL |

El cálculo conserva parámetros y resultados, incluidos los costos unitarios FIFO, dentro de `settings_snapshot`. La fila no se actualiza ni se borra. El cálculo no descuenta inventario.

### Tabla: cost_additional_items

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| cost_calculation_id | UUID | FK cost_calculations |
| description | VARCHAR(200) | NOT NULL |
| amount | NUMERIC(14,2) | NOT NULL |

---

## 7. Cotizaciones y pedidos

### Tabla: document_sequences

| Campo | Tipo | Restricciones |
|---|---|---|
| key | VARCHAR(50) | PK |
| next_value | INTEGER | NOT NULL, >= 1 |
| updated_at | TIMESTAMPTZ | NOT NULL |

Claves iniciales: `quotes` y `orders`. El siguiente folio se obtiene bloqueando la fila (`FOR UPDATE`) e incrementando `next_value`. Formato: `COT-000001` y `PED-000001`.

### Tabla: quotes

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| folio | VARCHAR(50) | UNIQUE, NOT NULL |
| customer_id | UUID | FK customers |
| user_id | UUID | FK users |
| status | VARCHAR(30) | NOT NULL |
| subtotal | NUMERIC(14,2) | NOT NULL |
| discount_type | VARCHAR(20) | NULL |
| discount_value | NUMERIC(14,4) | NULL |
| discount_amount | NUMERIC(14,2) | DEFAULT 0 |
| discount_reason | TEXT | NULL |
| total | NUMERIC(14,2) | NOT NULL |
| valid_until | DATE | NULL |
| notes | TEXT | NULL |
| pdf_storage_key | TEXT | NULL |
| created_at | TIMESTAMPTZ | NOT NULL |
| updated_at | TIMESTAMPTZ | NOT NULL |

Estados: `DRAFT`, `SENT`, `ACCEPTED`, `REJECTED`, `EXPIRED`. Solo `DRAFT` se edita. `valid_until` es obligatorio para enviar. El descuento de documento no se prorratea entre partidas: `total = subtotal − discount_amount`. Tipos de descuento: `PERCENT` y `FIXED`. `10` en porcentaje significa 10%.

### Tabla: quote_items

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| quote_id | UUID | FK quotes |
| product_id | UUID | FK products, NULL |
| variant_id | UUID | FK product_variants, NULL |
| description | TEXT | NOT NULL |
| sku_snapshot | VARCHAR(100) | NULL |
| quantity | NUMERIC(14,4) | NOT NULL |
| unit_price | NUMERIC(14,2) | NOT NULL |
| discount_type | VARCHAR(20) | NULL |
| discount_value | NUMERIC(14,4) | NULL |
| discount_amount | NUMERIC(14,2) | DEFAULT 0 |
| discount_reason | TEXT | NULL |
| line_total | NUMERIC(14,2) | NOT NULL |
| is_custom | BOOLEAN | DEFAULT FALSE |
| cost_input | JSONB | NULL |
| sort_order | INTEGER | DEFAULT 0 |
| created_at | TIMESTAMPTZ | NOT NULL |

`cost_input` guarda la receta (impresora, horas, materiales y adicionales) para la vista previa y para persistir el cálculo al enviar. Una partida personalizada exige receta; una de catálogo puede usar solo el precio vigente. El precio ofrecido (`unit_price`) puede apartarse del sugerido.

### Tabla: orders

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| folio | VARCHAR(50) | UNIQUE, NOT NULL |
| customer_id | UUID | FK customers |
| quote_id | UUID | FK quotes, NULL |
| status | VARCHAR(30) | NOT NULL |
| subtotal | NUMERIC(14,2) | NOT NULL |
| discount_type | VARCHAR(20) | NULL |
| discount_value | NUMERIC(14,4) | NULL |
| discount_amount | NUMERIC(14,2) | DEFAULT 0 |
| discount_reason | TEXT | NULL |
| total | NUMERIC(14,2) | NOT NULL |
| delivery_name | VARCHAR(200) | NOT NULL |
| delivery_phone | VARCHAR(30) | NULL |
| delivery_address | JSONB | NULL |
| created_at | TIMESTAMPTZ | NOT NULL |
| updated_at | TIMESTAMPTZ | NOT NULL |

Estados: `OPEN` y `COMPLETED`. `quote_id` es único cuando no es nulo (índice único parcial). Un pedido sin `quote_id` es una venta directa. La dirección de entrega es fotografía histórica (`line1`, `line2`, `city`, `state`, `postalCode`, `notes`) y puede quedar vacía cuando la venta ya se entregó. El saldo no se almacena; se deriva de los pagos.

### Tabla: order_items

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| order_id | UUID | FK orders |
| product_id | UUID | FK products, NULL |
| variant_id | UUID | FK product_variants, NULL |
| description_snapshot | TEXT | NOT NULL |
| sku_snapshot | VARCHAR(100) | NULL |
| quantity | NUMERIC(14,4) | NOT NULL |
| unit_price | NUMERIC(14,2) | NOT NULL |
| discount_type | VARCHAR(20) | NULL |
| discount_value | NUMERIC(14,4) | NULL |
| discount_amount | NUMERIC(14,2) | DEFAULT 0 |
| discount_reason | TEXT | NULL |
| line_total | NUMERIC(14,2) | NOT NULL |
| is_custom | BOOLEAN | DEFAULT FALSE |
| sort_order | INTEGER | DEFAULT 0 |
| created_at | TIMESTAMPTZ | NOT NULL |

Los detalles del pedido conservarán una fotografía de la información comercial para no depender de cambios posteriores en el catálogo.

---

## 8. Pagos

### Tabla: payments

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| order_id | UUID | FK orders |
| user_id | UUID | FK users |
| payment_method | VARCHAR(30) | NOT NULL |
| amount | NUMERIC(14,2) | NOT NULL, > 0 |
| paid_at | TIMESTAMPTZ | NOT NULL |
| reference | VARCHAR(150) | NULL |
| notes | TEXT | NULL |
| created_at | TIMESTAMPTZ | NOT NULL |

Métodos: CASH, BANK_TRANSFER y CARD.

Los pagos serán registros independientes e inmutables. El saldo del pedido se calculará a partir del total y los pagos aplicables, sin depender de un saldo capturado manualmente. La cobertura derivada es `UNPAID`, `PARTIAL` o `PAID`.

### Tabla: operating_expenses

Egreso operativo que no es compra de bobina: empaques, etiquetas, pintura, pegamento, herramientas, membresías u otros.

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| category | VARCHAR(30) | NOT NULL. `PACKAGING`, `LABELS`, `PAINT`, `GLUE`, `TOOLS`, `MEMBERSHIP`, `OTHER` |
| description | VARCHAR(200) | NOT NULL |
| amount | NUMERIC(14,2) | NOT NULL, > 0 |
| spent_at | TIMESTAMPTZ | NOT NULL |
| user_id | UUID | FK users |
| created_at | TIMESTAMPTZ | NOT NULL |

El importe suma a los gastos del día de negocio de `spent_at`. No cambia el saldo de un pedido.

---

## 9. Producción

### Tabla: production_orders

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| folio | VARCHAR(50) | UNIQUE, NOT NULL |
| order_id | UUID | FK orders |
| status | VARCHAR(30) | NOT NULL |
| created_at | TIMESTAMPTZ | NOT NULL |
| closed_at | TIMESTAMPTZ | NULL |
| closed_by | UUID | FK users, NULL |

### Tabla: production_jobs

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| production_order_id | UUID | FK production_orders |
| order_item_id | UUID | FK order_items |
| printer_id | UUID | FK printers, NULL hasta asignar |
| replaces_job_id | UUID | FK production_jobs, NULL; reimpresión del trabajo fallido o rechazado |
| status | VARCHAR(30) | NOT NULL |
| estimated_hours | NUMERIC(10,2) | NULL |
| actual_hours | NUMERIC(10,2) | NULL |
| started_at | TIMESTAMPTZ | NULL; primer inicio, inmutable |
| finished_at | TIMESTAMPTZ | NULL |
| created_at | TIMESTAMPTZ | NOT NULL |

Estados: PENDING, SCHEDULED, IN_PRODUCTION, PAUSED, FINISHED, FAILED, CANCELLED.

La orden de fabricación usa OPEN y CLOSED. Folios `OF-` vía `document_sequences` clave `production_orders`.

### Tabla: production_job_events

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| production_job_id | UUID | FK production_jobs |
| previous_status | VARCHAR(30) | NULL |
| new_status | VARCHAR(30) | NOT NULL |
| user_id | UUID | FK users |
| occurred_at | TIMESTAMPTZ | NOT NULL |
| notes | TEXT | NULL |

### Tabla: material_consumptions

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| production_job_id | UUID | FK production_jobs |
| material_lot_id | UUID | FK material_lots |
| quantity_g | NUMERIC(14,4) | NOT NULL |
| unit_cost_snapshot | NUMERIC(14,4) | NOT NULL |
| total_cost_snapshot | NUMERIC(14,2) | NOT NULL |
| created_at | TIMESTAMPTZ | NOT NULL |

### Tabla: quality_checks

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| production_job_id | UUID | FK production_jobs |
| user_id | UUID | FK users |
| result | VARCHAR(20) | NOT NULL |
| observations | TEXT | NULL |
| checked_at | TIMESTAMPTZ | NOT NULL |

Resultados: APPROVED y REJECTED.

### Tabla: printer_maintenance_schedules

Agenda operativa de mantenimiento preventivo por impresora. Las instrucciones y la periodicidad viven en código compartido; esta tabla guarda el último cierre de cada tarea.

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| printer_id | UUID | FK printers |
| kind | VARCHAR(40) | NOT NULL. Único junto con `printer_id` |
| last_completed_at | TIMESTAMPTZ | NULL hasta el primer cierre |
| created_at | TIMESTAMPTZ | NOT NULL |
| updated_at | TIMESTAMPTZ | NOT NULL |

`kind`: `Y_RAIL`, `Z_LEADSCREW`, `NOZZLE`, `EXTRUDER_GEAR`, `FANS`, `BELT` o `BUILD_PLATE`. El consumo de rollos se calcula con `material_consumptions` de trabajos asignados a la impresora posteriores al ancla (`last_completed_at` o, si falta, `printers.created_at`). 1 rollo = 1000 g.

### Tabla: alert_settings

Fila única (`id = 1`) con los umbrales de las alertas del panel. Un valor NULL conserva el comportamiento por defecto.

| Campo | Tipo | Restricciones |
|---|---|---|
| id | INTEGER | PK, siempre 1 |
| finished_minimum | INTEGER | NULL, >= 0. Por defecto 2 unidades libres |
| material_minimum_grams | INTEGER | NULL, >= 0. Por defecto 500 g |
| maintenance_soon_days | INTEGER | NULL, >= 0. Por defecto 3 días en tareas semanales y 7 en las demás. Se limita al intervalo de cada tarea menos un día. No afecta a las tareas por rollos |
| updated_at | TIMESTAMPTZ | NOT NULL |

---

## 10. Inventario de productos terminados

Resuelto en la fase 6. La existencia se calcula con los movimientos. `order_item_id` aparta la cantidad para esa partida; si es nulo, la cantidad es libre de ese producto y variante. Un producto personalizado solo puede tener movimientos apartados.

### Tabla: finished_inventory_movements

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| product_id | UUID | FK products, NULL |
| variant_id | UUID | FK product_variants, NULL |
| order_item_id | UUID | FK order_items, NULL |
| movement_type | VARCHAR(30) | NOT NULL. `IN_QUALITY`, `IN_MANUAL` o `OUT_DELIVERY` |
| quantity | NUMERIC(14,4) | NOT NULL, mayor que cero |
| delivery_item_id | UUID | FK delivery_items, NULL |
| quality_check_id | UUID | FK quality_checks, NULL |
| notes | TEXT | NULL |
| user_id | UUID | FK users |
| created_at | TIMESTAMPTZ | NOT NULL |

Hay un único `IN_QUALITY` por `order_item_id`. Un movimiento libre exige `product_id`. `IN_MANUAL` es existencia libre de un producto Propio. La cantidad disponible de una partida es su apartado más la existencia libre de su producto y variante.

---

## 11. Entregas

### Tabla: deliveries

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| order_id | UUID | FK orders |
| delivery_type | VARCHAR(30) | NOT NULL. `LOCAL` o `OWN_COURIER` |
| status | VARCHAR(30) | NOT NULL. En esta fase, `DELIVERED` |
| responsible_user_id | UUID | FK users |
| delivered_at | TIMESTAMPTZ | NOT NULL |
| notes | TEXT | NULL |
| created_at | TIMESTAMPTZ | NOT NULL |

### Tabla: delivery_items

| Campo | Tipo | Restricciones |
|---|---|---|
| id | UUID | PK |
| delivery_id | UUID | FK deliveries |
| order_item_id | UUID | FK order_items |
| quantity | NUMERIC(14,4) | NOT NULL, mayor que cero |

La salida descuenta primero el apartado de la partida y después la existencia libre. No puede superar lo pendiente de la partida ni lo disponible. El saldo del pedido no bloquea la entrega.

---

## 12. Índices recomendados

Crear índices para:

- `users.email`
- `permissions.key`
- `sessions.token`
- `sessions.user_id`
- `accounts.user_id`
- `verifications.identifier`
- `audit_logs.user_id`
- `audit_logs.created_at`
- `products.sku`
- `product_variants.sku`
- `quotes.folio`
- `orders.folio`
- `orders.customer_id`
- `orders.status`
- `payments.order_id`
- `material_lots.material_id`
- `material_lots.received_at`
- `inventory_movements.material_id`
- `production_jobs.status`
- `production_orders.order_id`
- `production_job_events.production_job_id`
- `finished_inventory_movements.order_item_id`
- `finished_inventory_movements.product_id, variant_id`
- `finished_inventory_movements.created_at`
- `deliveries.order_id`
- `delivery_items.delivery_id`
- `delivery_items.order_item_id`
- `cost_calculations.created_at`
- `cost_settings.effective_from`
- `margin_overrides.category_id`, `product_id` y `variant_id` con `effective_from`

---

## 13. Restricciones e integridad

1. No permitir cantidades negativas de inventario.
2. No permitir consumos superiores a las existencias disponibles.
3. No permitir importes negativos en pagos.
4. No permitir que el margen objetivo sea igual o superior al 100%.
5. No permitir que el peso restante de una bobina supere su peso inicial.
6. No permitir borrar físicamente movimientos de inventario o pagos.
7. Utilizar transacciones para descontar materiales y registrar sus movimientos.
8. Validar que un trabajo esté terminado y aprobado antes de ingresar el producto a inventario terminado.
9. Mantener snapshots de precios, costos y descripciones comerciales.
10. Utilizar restricciones UNIQUE para folios y SKU cuando corresponda.

---

## 14. Aspectos pendientes de definición técnica

- Política de pedidos y trabajos cancelados en el MVP.

Resuelto en la fase 4: descuentos por partida y documento sin prorrateo; PDF local en `KUBO_STORAGE_DIR`; zona `KUBO_BUSINESS_TIMEZONE`; folios `COT-/PED-` vía `document_sequences`.

Resuelto después: venta directa sin cotización previa, con pedido `COMPLETED` o `OPEN` y pago opcional solo si queda pendiente.



## Observaciones técnicas importantes
Antes de generar el esquema definitivo de Prisma, hay tres decisiones de diseño que recomiendo mantener:
- FIFO transaccional: la asignación de lotes debe ocurrir dentro de una transacción para evitar que dos trabajos consuman simultáneamente la misma existencia.
- Snapshots históricos: una cotización o pedido debe conservar sus precios y descripciones originales, independientemente de los cambios en el catálogo.
- Costos separados: electricidad, mantenimiento y depreciación deben calcularse una sola vez dentro del costo de fabricación.
