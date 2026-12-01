# Kubo Maker
## Documento maestro de alcance funcional — MVP

**Versión:** 1.0  
**Estado:** Borrador de consolidación  
**Producto:** Sistema de gestión para negocio de impresión 3D.

---

## 1. Objetivo del proyecto

Desarrollar una aplicación web responsive, instalable como PWA, para administrar las operaciones principales de Kubo Maker.

El sistema permitirá gestionar:

- Catálogo de productos y variantes.
- Clientes.
- Inventario de materiales y productos terminados.
- Costos de fabricación y precios sugeridos.
- Cotizaciones y pedidos.
- Ventas y pagos.
- Producción de trabajos de impresión 3D.
- Control de calidad.
- Entregas.

El objetivo del MVP es centralizar las operaciones esenciales, reducir registros manuales dispersos y proporcionar información confiable para tomar decisiones operativas y comerciales.

## 2. Alcance funcional

### 2.1 Usuarios, roles y seguridad

**RF-001.** Acceso mediante usuario y contraseña.

**RF-002.** Administración de usuarios.

**RF-003.** Roles y permisos diferenciados para:
- Administrador.
- Ventas.
- Producción.

**RF-004.** Restricción de acceso a módulos y operaciones según permisos.

**RF-005.** Bloqueo temporal después de cinco intentos fallidos de acceso, durante 15 minutos.

**RF-006.** Cierre automático de sesión después de 30 minutos de inactividad.

**RF-007.** Contraseñas con longitud mínima de 10 caracteres.

**RF-008.** Recuperación de contraseña mediante correo electrónico.

**RF-009.** Registro de operaciones relevantes y usuario responsable.

### 2.2 Catálogo de productos y variantes

**RF-010.** Alta, edición y consulta de productos.

**RF-011.** Productos propios y personalizados.

**RF-012.** Administración de categorías.

**RF-013.** Administración de variantes.

**RF-014.** SKU para identificar productos y variantes.

**RF-015.** Registro de descripción, precio de venta y características.

**RF-016.** Asociación de fotografías a productos.

**RF-017.** Soporte para varias fotografías por producto.

**RF-018.** Asociación de fotografías a variantes cuando corresponda.

**RF-019.** Consulta y búsqueda de productos.

### 2.3 Clientes

**RF-020.** Alta, edición y consulta de clientes.

**RF-021.** Registro de nombre, teléfono, correo y datos de contacto.

**RF-022.** Captura de dirección necesaria para cada pedido.

**RF-023.** Conservación de la dirección histórica asociada al pedido.

**RF-024.** Consulta de pedidos y cotizaciones asociados a un cliente.

### 2.4 Inventario de materias primas

**RF-025.** Administración de materiales de impresión 3D.

**RF-026.** Registro individual de bobinas.

**RF-027.** Registro de peso, costo de adquisición y material correspondiente.

**RF-028.** Control de existencias por material.

**RF-029.** Entradas manuales de inventario.

**RF-030.** Valuación de materiales mediante FIFO.

**RF-031.** Cálculo del costo por gramo a partir de las existencias y sus costos.

**RF-032.** Descuento de material al iniciar cada trabajo de impresión.

**RF-033.** Consulta del historial básico de movimientos.

**RF-034.** Consulta de existencias disponibles.

### 2.5 Costos y precios

**RF-035.** Configuración de costos generales.

**RF-036.** Configuración de tarifa eléctrica por kWh.

**RF-037.** Configuración de potencia de cada impresora en kW.

**RF-038.** Cálculo del costo eléctrico según potencia, horas de impresión y tarifa vigente.

**RF-039.** Configuración del costo de mantenimiento por hora de uso.

**RF-040.** Configuración de depreciación por hora de uso.

**RF-041.** Configuración de tarifa de mano de obra por hora.

**RF-042.** Configuración de porcentaje de desperdicio global y por material. El específico del material tendrá prioridad.

**RF-043.** Registro de costos adicionales manuales.

**RF-044.** Cálculo del costo de materiales con valoración FIFO y desperdicio.

**RF-045.** Cálculo del costo total de fabricación.

**RF-046.** Registro del tiempo estimado de impresión y trabajo manual.

**RF-047.** Configuración de margen objetivo general.

**RF-048.** Márgenes específicos por categoría, producto o variante.

**RF-049.** Cálculo del precio sugerido mediante la fórmula:

Precio sugerido = Costo total / (1 - Margen objetivo).

**RF-050.** Redondeo configurable del precio sugerido a pesos enteros, múltiplos de 5 o múltiplos de 10.

**RF-051.** Actualización del precio sugerido cuando cambien los costos o márgenes.

**RF-052.** El precio vigente de venta no se modificará automáticamente.

**RF-053.** Conservación del historial de costos y parámetros utilizados en cada cálculo.

**RF-054.** Los cambios de tarifa eléctrica solo afectarán cálculos futuros.

### 2.6 Cotizaciones y pedidos

**RF-055.** Creación de cotizaciones para productos de catálogo.

**RF-056.** Creación de cotizaciones personalizadas desde cero.

**RF-057.** Registro de descripción, materiales, cantidades y tiempos estimados para trabajos personalizados.

**RF-058.** Utilización del mismo motor de costos para productos de catálogo y personalizados.

**RF-059.** Registro de costos adicionales específicos de cada trabajo.

**RF-060.** Cálculo automático del costo y precio sugerido.

**RF-061.** Posibilidad de establecer manualmente el precio final ofrecido.

**RF-062.** Generación de cotizaciones en PDF.

**RF-063.** Descarga del PDF para envío manual por WhatsApp o correo.

**RF-064.** Estados de cotización: borrador, enviada, aceptada, rechazada y vencida.

**RF-065.** Conversión de cotizaciones aceptadas en pedidos.

**RF-066.** Registro de vigencia de cotizaciones.

**RF-067.** Conservación de los parámetros y resultados de costos asociados a cada cotización.

**RF-068.** Registro de pedidos y asociación con clientes.

**RF-069.** Consulta de pedidos y sus estados.

### 2.7 Ventas y pagos

**RF-070.** Registro de pagos manuales.

**RF-071.** Métodos de pago: efectivo, transferencia bancaria y tarjeta.

**RF-072.** Registro de anticipos y pagos parciales.

**RF-073.** Soporte para pagos mixtos.

**RF-074.** Cálculo automático del saldo pendiente.

**RF-075.** Registro de fecha, importe y usuario responsable del pago.

**RF-076.** Conservación del historial de pagos por pedido.

**RF-077.** Descuentos manuales por porcentaje o importe fijo.

**RF-078.** Descuentos aplicables por producto o pedido.

**RF-079.** Restricción de descuentos según permisos.

**RF-080.** Registro del descuento aplicado y motivo opcional.

### 2.8 Producción

**RF-081.** Registro y administración de impresoras.

**RF-082.** Registro de características técnicas de cada impresora.

**RF-083.** Creación de órdenes de fabricación vinculadas a pedidos.

**RF-084.** Soporte para órdenes con múltiples productos y trabajos independientes.

**RF-085.** Asignación manual de trabajos a impresoras.

**RF-086.** Registro de tiempos estimados de impresión a partir de Bambu Studio.

**RF-087.** Registro manual de horas de uso de impresoras.

**RF-088.** Estados de trabajos: pendiente, programado, en producción, pausado, terminado, fallido y cancelado.

**RF-089.** Registro de transiciones de estado, usuario y fecha/hora.

**RF-090.** Registro de inicio y finalización de trabajos.

**RF-091.** Registro de pausas y reanudaciones.

**RF-092.** Cálculo de tiempo efectivo y tiempo transcurrido.

**RF-093.** Registro de fallas y posibilidad de generar un nuevo trabajo para reimpresión.

**RF-094.** Consulta del avance de producción por pedido y producto.

**RF-095.** Control básico de calidad con resultado aprobado o rechazado.

**RF-096.** Registro del responsable, fecha/hora y observaciones opcionales de calidad.

**RF-097.** Un producto rechazado no podrá pasar a listo para entrega.

**RF-098.** Cierre de orden de fabricación cuando todos los trabajos estén terminados y los productos aprobados.

**RF-099.** Consulta de trabajos pendientes, en producción y terminados.

### 2.9 Inventario de productos terminados

**RF-100.** Registro de productos terminados disponibles para venta.

**RF-101.** Entrada de productos terminados al inventario después de aprobar calidad.

**RF-102.** Consulta de existencias disponibles.

**RF-103.** Registro de salidas por entrega.

**RF-104.** Consulta del historial básico de entradas y salidas.

### 2.10 Entregas

**RF-105.** Registro de entregas asociadas a pedidos.

**RF-106.** Modalidades de entrega local o mediante repartidor propio.

**RF-107.** Registro de fecha, responsable y estado de entrega.

**RF-108.** Consulta de pedidos listos para entrega.

**RF-109.** Posibilidad de entregar pedidos con saldo pendiente.

**RF-110.** Conservación del historial de entrega.

## 3. Requerimientos no funcionales

**RNF-001.** Aplicación web responsive, priorizando su uso en tabletas.

**RNF-002.** Soporte PWA para instalación en dispositivos compatibles.

**RNF-003.** Arquitectura frontend y backend desacoplados mediante API.

**RNF-004.** Base de datos relacional.

**RNF-005.** Almacenamiento separado para fotografías y documentos.

**RNF-006.** Comunicación segura mediante HTTPS.

**RNF-007.** Contraseñas almacenadas mediante algoritmos de hash seguros.

**RNF-008.** Validaciones de datos en frontend y backend.

**RNF-009.** Control de permisos en backend.

**RNF-010.** Registro de operaciones relevantes para auditoría.

**RNF-011.** Respaldos periódicos de base de datos y archivos.

**RNF-012.** Ambientes separados de desarrollo, pruebas y producción.

**RNF-013.** Control de versiones del código fuente.

**RNF-014.** Pruebas automatizadas para operaciones críticas.

## 4. Funcionalidades fuera del MVP

Las siguientes funcionalidades quedan expresamente reservadas para fases futuras:

- Autenticación de dos factores.
- Integración con terminales bancarias.
- Reembolsos y devoluciones.
- Apertura y cierre de caja.
- Cancelación formal de pedidos.
- Versionamiento avanzado de cotizaciones.
- Envío automático de cotizaciones y notificaciones.
- Integraciones directas con Bambu Studio.
- Automatización de asignación de impresoras.
- Gestión avanzada de mantenimiento.
- Gestión de proveedores y compras.
- Múltiples almacenes y transferencias.
- Reportes avanzados de rentabilidad.
- Costos reales frente a estimados.
- Gestión avanzada de clientes.
- Datos fiscales y facturación CFDI.
- Integraciones con paqueterías.
- Aplicación móvil nativa.
- Funcionalidades avanzadas de marketing y promociones.

## 5. Reglas generales de negocio

1. Los materiales se valoran mediante FIFO.
2. Los costos históricos no se modifican cuando cambian los parámetros generales.
3. El precio sugerido no sustituye automáticamente al precio vigente.
4. Los tiempos y consumos de impresión se capturan manualmente desde Bambu Studio.
5. El inventario de materiales se descuenta al iniciar cada trabajo.
6. Las pausas no generan un nuevo descuento de materiales.
7. Los trabajos fallidos requieren un nuevo trabajo para reimpresión.
8. Un producto rechazado en calidad no puede entregarse.
9. Los pagos registrados se conservan en el historial.
10. Los pedidos pueden entregarse con saldo pendiente.
11. Las cotizaciones aceptadas pueden convertirse en pedidos.
12. Las funcionalidades marcadas como futuras no forman parte de los criterios de aceptación del MVP.

## 6. Criterio de finalización del MVP

El MVP se considerará funcionalmente completo cuando permita realizar el flujo principal:

**Producto → Cotización → Pedido → Pago → Inventario → Costeo → Producción → Calidad → Producto terminado → Entrega.**

El sistema deberá conservar la trazabilidad de las operaciones y los registros históricos relevantes.

## 7. Control de cambios

Este documento constituye la línea base funcional inicial.

Toda modificación posterior deberá:
- Identificar el requerimiento afectado.
- Evaluar impacto funcional y técnico.
- Determinar si pertenece al MVP o al backlog futuro.
- Mantener trazabilidad con las decisiones aprobadas.

## 8. Colores e identidad

El proyecto debe de mantener una interfaz limpa y simple utilizando los colores de identidad siguientes:

### Primary
#2449a4

### Accent
#ea51a1

### Seconday
#a0cae0

### Background 
#f1ece6



