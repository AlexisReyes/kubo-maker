La propuesta utilizará una estructura relacional normalizada, evitando duplicar información y conservando el historial de operaciones.
1. Arquitectura de datos propuesta
Dividiremos la base de datos en 10 áreas funcionales:
Área	Responsabilidad
Usuarios	Usuarios, roles y permisos
Catálogo	Productos, categorías y variantes
Clientes	Información y direcciones
Inventario	Materiales, bobinas y movimientos
Costos	Parámetros, cálculos e históricos
Comercial	Cotizaciones, pedidos y detalles
Pagos	Registro de pagos y métodos
Producción	Impresoras, órdenes y trabajos
Calidad	Inspecciones y resultados
Entregas	Entregas y productos entregados

2. Diagrama entidad-relación
El siguiente diagrama representa la estructura principal propuesta. Es un modelo conceptual inicial; posteriormente definiremos campos, tipos de datos, índices y restricciones.


erDiagram
    USERS ||--o{ QUOTES : creates
    USERS ||--o{ PAYMENTS : registers
    USERS ||--o{ PRODUCTION_JOBS : operates
    USERS ||--o{ QUALITY_CHECKS : inspects

    ROLES ||--o{ USERS : assigns
    ROLES ||--o{ ROLE_PERMISSIONS : grants
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : includes
    USERS ||--o{ SESSIONS : opens
    USERS ||--o{ ACCOUNTS : owns
    USERS ||--o{ AUDIT_LOGS : records

    CUSTOMERS ||--o{ QUOTES : requests
    CUSTOMERS ||--o{ ORDERS : owns

    CATEGORIES ||--o{ PRODUCTS : groups
    PRODUCTS ||--o{ VARIANTS : has
    PRODUCTS ||--o{ PRODUCT_IMAGES : contains
    VARIANTS ||--o{ PRODUCT_IMAGES : illustrates

    QUOTES ||--o{ QUOTE_ITEMS : contains
    QUOTE_ITEMS ||--o| PRODUCTS : references
    QUOTES ||--o| ORDERS : converts
    ORDERS ||--o{ ORDER_ITEMS : contains

    PRODUCTS ||--o{ ORDER_ITEMS : references
    VARIANTS ||--o{ ORDER_ITEMS : specifies

    ORDERS ||--o{ PAYMENTS : receives
    ORDERS ||--o{ PRODUCTION_ORDERS : generates

    MATERIALS ||--o{ MATERIAL_LOTS : has
    MATERIALS ||--o{ INVENTORY_MOVEMENTS : records
    MATERIAL_LOTS ||--o{ INVENTORY_MOVEMENTS : tracks

    PRINTERS ||--o{ PRODUCTION_JOBS : assigned
    PRODUCTION_ORDERS ||--o{ PRODUCTION_JOBS : contains
    ORDER_ITEMS ||--o{ PRODUCTION_JOBS : produces

    PRODUCTION_JOBS ||--o{ MATERIAL_CONSUMPTIONS : consumes
    MATERIAL_LOTS ||--o{ MATERIAL_CONSUMPTIONS : supplies

    PRODUCTION_JOBS ||--o{ QUALITY_CHECKS : inspected
    PRODUCTS ||--o{ FINISHED_INVENTORY_MOVEMENTS : stocks
    ORDER_ITEMS ||--o{ FINISHED_INVENTORY_MOVEMENTS : reserves
    ORDERS ||--o{ DELIVERIES : delivered
    DELIVERIES ||--o{ DELIVERY_ITEMS : contains
    ORDER_ITEMS ||--o{ DELIVERY_ITEMS : ships
    DELIVERY_ITEMS ||--o{ FINISHED_INVENTORY_MOVEMENTS : issues

    PRODUCTS ||--o{ COST_CALCULATIONS : costs
    VARIANTS ||--o{ COST_CALCULATIONS : costs
    QUOTE_ITEMS ||--o{ COST_CALCULATIONS : snapshots
    PRINTERS ||--o{ COST_CALCULATIONS : drives
    COST_CALCULATIONS ||--o{ COST_ADDITIONAL_ITEMS : includes
    CATEGORIES ||--o{ MARGIN_OVERRIDES : specializes
    PRODUCTS ||--o{ MARGIN_OVERRIDES : specializes
    VARIANTS ||--o{ MARGIN_OVERRIDES : specializes
    PRODUCTS ||--o| COST_PROFILES : prices
    VARIANTS ||--o| COST_PROFILES : prices
    USERS ||--o{ INVENTORY_MOVEMENTS : records

    ROLES {
        uuid id PK
        string name
    }

    USERS {
        uuid id PK
        uuid role_id FK
        string email
        boolean email_verified
        boolean active
        int failed_attempts
        datetime locked_until
    }

    PERMISSIONS {
        uuid id PK
        string key
    }

    ROLE_PERMISSIONS {
        uuid role_id PK
        uuid permission_id PK
    }

    ACCOUNTS {
        uuid id PK
        uuid user_id FK
        string provider_id
        string password
    }

    SESSIONS {
        uuid id PK
        uuid user_id FK
        string token
        datetime expires_at
    }

    VERIFICATIONS {
        uuid id PK
        string identifier
        string value
        datetime expires_at
    }

    AUDIT_LOGS {
        uuid id PK
        uuid user_id FK
        string action
        string entity_type
        uuid entity_id
        datetime created_at
    }

    CATEGORIES {
        uuid id PK
        string name
        boolean is_active
    }

    PRODUCTS {
        uuid id PK
        uuid category_id FK
        string name
        string sku
        text characteristics
        decimal sale_price
        decimal unit_cost
        decimal distributor_price
        string product_type
        boolean is_active
    }

    VARIANTS {
        uuid id PK
        uuid product_id FK
        string sku
        string name
        decimal sale_price
        decimal distributor_price
        boolean is_active
    }

    PRODUCT_IMAGES {
        uuid id PK
        uuid product_id FK
        uuid variant_id FK
        string storage_key
        string filename
        int sort_order
    }

    CUSTOMERS {
        uuid id PK
        string name
        string phone
        string email
        text notes
        boolean is_active
    }

    MATERIALS {
        uuid id PK
        string name
        string material_type
        decimal waste_percentage
        boolean is_active
    }

    MATERIAL_LOTS {
        uuid id PK
        uuid material_id FK
        decimal initial_weight_g
        decimal remaining_weight_g
        decimal purchase_cost
        datetime received_at
    }

    INVENTORY_MOVEMENTS {
        uuid id PK
        uuid material_id FK
        uuid material_lot_id FK
        uuid user_id FK
        string movement_type
        decimal quantity_g
        datetime created_at
    }

    DOCUMENT_SEQUENCES {
        string key PK
        int next_value
    }

    QUOTES {
        uuid id PK
        string folio
        uuid customer_id FK
        uuid user_id FK
        string status
        decimal subtotal
        decimal discount_amount
        decimal total
        date valid_until
        string pdf_storage_key
    }

    QUOTE_ITEMS {
        uuid id PK
        uuid quote_id FK
        uuid product_id FK
        uuid variant_id FK
        string description
        decimal quantity
        decimal unit_price
        decimal discount_amount
        decimal line_total
        boolean is_custom
        json cost_input
    }

    ORDERS {
        uuid id PK
        string folio
        uuid customer_id FK
        uuid quote_id FK
        string status
        decimal subtotal
        decimal discount_amount
        decimal total
        string delivery_name
        json delivery_address
    }

    ORDER_ITEMS {
        uuid id PK
        uuid order_id FK
        uuid product_id FK
        uuid variant_id FK
        string description_snapshot
        decimal quantity
        decimal unit_price
        decimal discount_amount
        decimal line_total
    }

    PAYMENTS {
        uuid id PK
        uuid order_id FK
        uuid user_id FK
        string payment_method
        decimal amount
        datetime paid_at
    }

    PRINTERS {
        uuid id PK
        string name
        decimal power_kw
        decimal maintenance_cost_per_hour
        decimal acquisition_cost
        decimal residual_value
        decimal useful_life_hours
        boolean is_active
    }

    COST_SETTINGS {
        uuid id PK
        decimal electricity_price_kwh
        decimal labor_rate_hour
        decimal global_waste_percentage
        decimal default_margin
        string rounding_mode
        datetime effective_from
    }

    MARGIN_OVERRIDES {
        uuid id PK
        string scope_type
        uuid category_id FK
        uuid product_id FK
        uuid variant_id FK
        decimal margin_percentage
        datetime effective_from
    }

    PRODUCTION_ORDERS {
        uuid id PK
        string folio
        uuid order_id FK
        string status
        datetime created_at
        datetime closed_at
        uuid closed_by FK
    }

    PRODUCTION_JOBS {
        uuid id PK
        uuid production_order_id FK
        uuid order_item_id FK
        uuid printer_id FK
        uuid replaces_job_id FK
        string status
        decimal estimated_hours
        decimal actual_hours
        datetime started_at
        datetime finished_at
    }

    PRODUCTION_JOB_EVENTS {
        uuid id PK
        uuid production_job_id FK
        string previous_status
        string new_status
        uuid user_id FK
        datetime occurred_at
        string notes
    }

    MATERIAL_CONSUMPTIONS {
        uuid id PK
        uuid production_job_id FK
        uuid material_lot_id FK
        decimal quantity_g
        decimal unit_cost_snapshot
        decimal total_cost_snapshot
    }

    QUALITY_CHECKS {
        uuid id PK
        uuid production_job_id FK
        uuid user_id FK
        string result
        string observations
        datetime checked_at
    }

    COST_CALCULATIONS {
        uuid id PK
        uuid product_id FK
        uuid variant_id FK
        uuid quote_item_id FK
        uuid printer_id FK
        json settings_snapshot
        decimal material_cost
        decimal electricity_cost
        decimal maintenance_cost
        decimal depreciation_cost
        decimal labor_cost
        decimal additional_cost
        decimal total_cost
        decimal suggested_price
    }

    COST_ADDITIONAL_ITEMS {
        uuid id PK
        uuid cost_calculation_id FK
        string description
        decimal amount
    }

    FINISHED_INVENTORY_MOVEMENTS {
        uuid id PK
        uuid product_id FK
        uuid variant_id FK
        uuid order_item_id FK
        string movement_type
        decimal quantity
        uuid delivery_item_id FK
        uuid quality_check_id FK
        datetime created_at
    }

    DELIVERIES {
        uuid id PK
        uuid order_id FK
        string delivery_type
        string status
        uuid responsible_user_id FK
        datetime delivered_at
    }

    DELIVERY_ITEMS {
        uuid id PK
        uuid delivery_id FK
        uuid order_item_id FK
        decimal quantity
    }




3. Reglas importantes del diseño
Estas reglas son especialmente importantes para evitar problemas contables y operativos.
A. Inventario FIFO
Cada bobina será un lote independiente.

Ejemplo:
Bobina	Cantidad inicial	Costo
PLA blanco 01	1,000 g	$300
PLA blanco 02	1,000 g	$350
PLA blanco 03	1,000 g	$320

Al consumir material, el sistema utilizará primero el lote más antiguo con existencia disponible.

Los movimientos de inventario serán históricos y no deberán eliminarse físicamente.
B. Costos históricos
El diagrama deja de resumir máquina en un solo importe. Electricidad, mantenimiento y depreciación se guardan por separado, como el diccionario. `quote_item_id` referencia `quote_items` desde la fase 4.
Cada cálculo de costos conservará una fotografía de:
- Precio de los materiales.
- Tarifa eléctrica.
- Potencia de la impresora.
- Tiempo estimado.
- Mantenimiento.
- Depreciación.
- Mano de obra.
- Desperdicio.
- Margen aplicado.
- Precio sugerido.
Esto permitirá consultar cotizaciones antiguas sin que cambien sus importes cuando se actualicen los parámetros.
C. Pedidos y producción
La relación será:
Pedido

Orden de fabricación

Trabajos de impresión

Control de calidad

Inventario de productos terminados

Entrega


D. Seguridad e integridad
Recomiendo implementar desde el inicio:
- UUID como identificador principal.
- Claves foráneas y restricciones de integridad.
- Transacciones para operaciones de inventario y pagos.
- Campos created_at y updated_at.
- Registro de usuario responsable en operaciones críticas.
- Eliminación lógica para catálogos cuando corresponda.
- Prohibición de modificar movimientos históricos de inventario y pagos.
4. Decisiones técnicas que recomiendo
Componente	Tecnología
Base de datos	PostgreSQL
ORM	Prisma
Backend	NestJS
Frontend	Next.js + React
Lenguaje	TypeScript
Almacenamiento	S3 compatible
Autenticación	Sesiones seguras
Infraestructura	Docker

5. Aspectos pendientes de cerrar en el modelo
1. Inventario terminado: resuelto en la fase 6 con movimientos. La cantidad apartada lleva `order_item_id`; la existencia libre lo deja nulo y exige producto. La entrega descuenta primero lo apartado.
2. Ventas directas: resuelto. Se registra un pedido sin cotización, `COMPLETED` si ya se entregó o `OPEN` si sigue pendiente.
3. Direcciones de entrega: resuelto en fase 4 como fotografía en el pedido (`delivery_name`, `delivery_phone`, `delivery_address`). En una venta ya entregada la dirección puede quedar vacía.
4. Historial de estados: cotizaciones y pedidos usan `audit_logs`; pagos son inmutables; producción conserva su historial propio.


