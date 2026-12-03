# Diseño técnico: catálogo y clientes

**Estado:** implementado en local sobre la fundación. La fase queda parcial: RF-022, RF-023 y el historial comercial con datos reales dependen de cotizaciones y pedidos.

**Alcance:** segunda entrega de `docs/roadmap.md` (RF-010 a RF-021); RF-024 solo como contrato vacío.

**Riesgo:** medio en catálogo y clientes; item 2 para permisos nuevos; item 5 si se agrega `multer` para subidas.

## Decisiones de diseño

| Decisión | Propuesta | Motivo |
|---|---|---|
| Permisos de catálogo | `catalog.read` (Administrador, Ventas, Producción) y `catalog.manage` (solo Administrador). Quien tiene manage también recibe read. | Ventas consulta; Producción necesita el catálogo operativo; solo Administrador lo edita. |
| Permisos de clientes | `customers.read` y `customers.manage` para Administrador y Ventas. Producción no los recibe. | El flujo comercial es de Ventas; el taller no administra clientes. |
| Dirección del cliente | Fuera de esta fase. Vive como fotografía en el pedido. | El diccionario ya lo decide; RF-022/RF-023 se cierran con pedidos. |
| Historial comercial | `GET /api/v1/customers/:id/history` responde `{ quotes: [], orders: [] }`. | RF-024 necesita un contrato estable antes de existir cotizaciones y pedidos. |
| Almacenamiento de fotos | Puerto local con `KUBO_STORAGE_DIR`; sin MinIO ni S3 remoto. | Misma restricción de la fundación: sin proveedor externo no autorizado. |
| SKU | Único en productos y en variantes; el servicio rechaza cruces entre ambas tablas. | RF-014 pide identificación clara sin una tabla extra. |
| Precio de variante | `sale_price` nulo hereda el del producto; la API expone `effectiveSalePrice`. | Evita duplicar fuente de verdad en la base. |
| Baja | Solo lógica (`is_active`). Las imágenes sí se borran con auditoría. | Los catálogos se desactivan; las fotos no son historial financiero. |

## Límites de componentes

| Componente | Responsabilidad en esta fase |
|---|---|
| `apps/web` | Pantallas de categorías, productos (variantes y fotos) y clientes; enlaces condicionados por permiso. |
| `apps/api` | Módulos Nest de categorías, productos, imágenes y clientes; validación, permisos, CSRF y auditoría. |
| `apps/api/src/storage` | Puerto de archivos e implementación local. |
| `packages/database` | Modelos Prisma, migración y seed de permisos nuevos. |
| `packages/shared` | Constantes de permisos y tipos compartidos del catálogo. |

## Modelo de datos de la fase

- `categories`: nombre único sin distinguir mayúsculas (`lower(name)`), descripción, `is_active`, timestamps.
- `products`: categoría obligatoria, nombre, descripción, características, SKU único, precio, `STANDARD`/`CUSTOM`, `is_active`, timestamps.
- `product_variants`: nombre, SKU único, precio opcional, `is_active`.
- `product_images`: producto, variante opcional del mismo producto, `storage_key`, `filename`, `sort_order`.
- `customers`: nombre, teléfono, correo opcional no único, notas, `is_active`, timestamps.

## Flujos y API

Prefijo `/api/v1`.

- Categorías: listar, crear, editar, activar o desactivar.
- Productos: listar con `q`, `categoryId`, `productType`, `includeInactive`, `limit` y `offset`; detalle; crear; editar; activar o desactivar.
- Variantes e imágenes bajo el producto.
- Clientes: listar, detalle, crear, editar, activar o desactivar; historial vacío.

Mutaciones auditadas. La descarga de imágenes exige sesión y `catalog.read`.

## Verificación prevista

- Seed: roles reciben solo los permisos acordados.
- API: permisos, SKU cruzado, precio heredado, validación de imagen, historial vacío, auditoría sin bytes.
- Suite de autenticación y seed existente en verde.
- Navegador: categoría, producto con variante y foto, cliente e historial vacío; Ventas sin edición de catálogo.

## Referencias

- Roadmap fase 2: `docs/roadmap.md`
- Requisitos: RF-010 a RF-024 en `docs/base.md`
- Diccionario: secciones Catálogo y Clientes
