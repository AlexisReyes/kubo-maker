# Roadmap del MVP de Kubo Maker

**Estado:** la fundación técnica corre en local con Better Auth, usuarios, permisos, auditoría y shell PWA. RF-008 y la fase quedan parciales: la recuperación solo está verificada con un adaptador de correo simulado.

**Criterio de orden:** dependencias y orden recomendado en `docs/arquitectura-tecnica.md`, sección 11.

**Fuente de requisitos:** `docs/base.md`; el diccionario de datos guía el modelo físico y el ER se considera conceptual.

## Objetivo

Entregar el MVP por fases verificables, manteniendo juntos el código, las pruebas y la documentación de cada funcionalidad. Esta hoja se actualizará cuando una fase cambie de estado; una fase solo se marcará como entregada cuando sus criterios de aceptación y verificaciones se hayan observado.

## Primera entrega propuesta: Fundación técnica

La primera entrega establece una base ejecutable para construir el resto del MVP, sin iniciar aún los módulos comerciales.

### Alcance

- Monorepo y servicios locales según la arquitectura propuesta: web, API, paquetes compartidos, base de datos y Docker Compose.
- PostgreSQL, Prisma, migraciones y datos iniciales para los roles Administrador, Ventas y Producción.
- Inicio de sesión, administración de usuarios, roles y autorización por permisos.
- Bloqueo tras cinco intentos fallidos durante 15 minutos, expiración por 30 minutos de inactividad y longitud mínima de contraseña de 10 caracteres.
- Flujo de recuperación de contraseña probado localmente con un adaptador simulado. La integración y el envío real requieren seleccionar un proveedor y autorización explícita; RF-008 no se considera completamente entregado hasta entonces.
- Registro de auditoría para operaciones relevantes.
- Shell web responsive e instalable como PWA.
- Pruebas automatizadas de autenticación, bloqueo, expiración, permisos y auditoría.

### Criterios de aceptación

- `docker compose up -d db` inicia PostgreSQL local; web y API pueden iniciarse en el host con los scripts npm. Migraciones y seed pueden ejecutarse de forma repetible.
- Una cuenta Administrador puede iniciar sesión y administrar usuarios; los otros roles no pueden acceder a esa administración.
- Se aplican y verifican el bloqueo, la expiración por inactividad y la política de longitud de contraseña.
- Las operaciones administrativas y de autenticación definidas como auditables persisten sus eventos sin almacenar contraseñas ni tokens en claro.
- El flujo de recuperación queda probado con un proveedor simulado. RF-008 y la fase no se marcan como completamente entregados hasta que se seleccione y autorice un proveedor real y se verifique su entrega.
- Las pruebas de la fase pasan y la interfaz ofrece el shell responsive/PWA previsto.

### Fuera de esta entrega

Catálogo, clientes, inventario, costos, cotizaciones, pedidos, pagos, producción, control de calidad, productos terminados y entregas. Estos módulos permanecen en el roadmap, no se consideran implementados por la fundación.

## Orden y estado del roadmap

Los criterios son límites de aceptación de cada fase; las pruebas automatizadas y la actualización de esta hoja acompañan cada entrega.

| Orden | Fase | Requerimientos principales | Criterio de aceptación resumido | Estado |
|---:|---|---|---|---|
| 1 | Fundación técnica, autenticación, usuarios y permisos | RF-001–RF-009; RNF-001–RNF-004 | Aplicación ejecutable localmente; login, usuarios, autorización, recuperación, auditoría y pruebas de seguridad básicas verificadas. | Parcial: flujos locales verificados; RF-008 sin proveedor real |
| 2 | Catálogo y clientes | RF-010–RF-024 | Categorías, productos, variantes/SKU, fotografías, clientes y consulta de historial funcionan mediante sus flujos principales. | Verificada en local: catálogo y clientes en esta fase; historial de cotizaciones y pedidos cerrado en la fase 4 |
| 3 | Inventario y costos | RF-025–RF-054 | Lotes y movimientos de material, consumo FIFO, impresoras, configuración de costos versionada y cálculos/snapshots reproducibles. | Verificada en local: FIFO, impresoras, tarifas y snapshots; el descuento al iniciar el trabajo quedó cerrado en la fase 5 |
| 4 | Cotizaciones, pedidos y pagos | RF-055–RF-080; RF-022–RF-024 | Cotizaciones y PDF, conversión a pedido, descuentos, pagos manuales y saldo derivado de pagos funcionan de extremo a extremo. | Verificada en local: API, PDF, conversión, pagos, historial y UI Comercial |
| 5 | Producción y calidad | RF-081–RF-099 | Trabajos de producción, impresora, historial de estados/tiempos y aprobación o rechazo de calidad quedan trazables. | Verificada en local: API, FIFO al iniciar, calidad, cierre y UI Taller |
| 6 | Productos terminados y entregas | RF-100–RF-110 | Existencias terminadas y entregas se registran con sus artículos, movimientos e historial; el flujo impide entregar cantidades no disponibles. | Verificada en local: entrada al aprobar, existencia apartada, entregas con saldo pendiente y UI Terminados/Entregas |
| 7 | Endurecimiento y lanzamiento | RNF-005–RNF-014 y flujos críticos | Pruebas integrales, seguridad, respaldos y despliegue documentados y verificados. | Verificada en local: guard de producción, cabeceras, respaldo/restauración, flujo crítico hasta calidad, docs y workflow; parcial HTTPS real y cron de respaldos |

**Regla de avance:** “En curso” requiere una tarea iniciada; “Entregada” requiere evidencia de aceptación y verificaciones de todos los requisitos de la fase. Si queda una integración pendiente —como el envío real de RF-008— se reporta como parcial, no como entregada.

## Hallazgos que deben reconciliarse

| Tema | Diferencia encontrada | Tratamiento propuesto |
|---|---|---|
| Permisos | Los requerimientos piden permisos diferenciados, pero el ER y el diccionario solo modelan roles. | Definir el catálogo y la asignación de permisos en el diseño de la fase 1. |
| Saldo de pedido | El ER almacenaba `ORDERS.balance`; el diccionario prohíbe editarlo y lo deriva de pagos. | Resuelto en fase 4: saldo derivado; el ER ya no muestra `balance`. |
| Costos | El ER resumía costos; el diccionario separa componentes y snapshots. | Reconciliado en la fase 3: el diagrama sigue al diccionario y los márgenes viven en `margin_overrides`. |
| Inventario terminado y entregas | La base incluye RF-100–104; el ER guardaba existencias y el diccionario, movimientos, sin artículos de entrega. | Resuelto para la fase 6: movimientos. Lo producido queda apartado en la partida (`order_item_id`) y la existencia libre es por producto y variante. `delivery_items` apunta a la partida del pedido. |
| Márgenes y descuentos | Había reglas requeridas sin campos suficientes para overrides y descuentos. | Márgenes en fase 3; descuentos por partida/documento en fase 4. |
| Auditoría | Existe `audit_logs`, pero faltaba el endpoint correspondiente en la arquitectura. | `GET /api/v1/audit-logs` exige el permiso `audit.read`, asignado a Administrador. |
| Autenticación | La base dice “usuario y contraseña”; arquitectura y diccionario utilizan email. No se modela la expiración de sesión. | La propuesta interpreta “usuario” como email y exige definir la estrategia de sesión en el diseño. |
| Decisiones abiertas | Sigue pendiente el proveedor de correo. Folios, descuentos, PDF local y zona horaria se cerraron en la fase 4. | No asumir proveedores externos no autorizados. |
| Estado de otros requisitos | La entrega directa, el alcance de mantenimiento de impresoras y la dirección de entrega aparecen con estados distintos entre documentos. | Aclarar y sincronizar los documentos antes de las fases afectadas. |

## Aprobación requerida

El alcance, el diseño y el plan fueron aprobados. La fase 1 ya tiene monorepo, PostgreSQL local, Prisma, autenticación, usuarios, permisos, auditoría y el shell PWA. No se marca como entregada porque el envío real de RF-008 sigue sin proveedor ni autorización.
