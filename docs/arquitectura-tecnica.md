Avanzamos con la **arquitectura técnica de Kubo Maker**. El objetivo es establecer una estructura que permita desarrollar el MVP por módulos, mantener el código organizado y facilitar futuras ampliaciones sin tener que reconstruir el sistema.

# **Kubo Maker — Arquitectura técnica**

Propuesta técnica

Versión 1.0

## **1. Stack tecnológico recomendado**

Propongo mantener las tecnologías que ya habíamos identificado:

| Componente           | Tecnología      | Función                  |
| -------------------- | --------------- | ------------------------ |
| Frontend             | Next.js + React | Interfaz de usuario      |
| Lenguaje             | TypeScript      | Desarrollo tipado        |
| Backend              | NestJS          | Lógica de negocio y API  |
| ORM                  | Prisma          | Acceso a datos           |
| Base de datos        | PostgreSQL      | Persistencia             |
| UI                   | Tailwind CSS    | Diseño responsive        |
| Almacenamiento       | S3 compatible   | Fotografías y documentos |
| Infraestructura      | Docker          | Despliegue               |
| Control de versiones | GitHub          | Código fuente            |

**Recomendación:** utilizar un monolito modular, no microservicios. Para el volumen y complejidad inicial de Kubo Maker, es más sencillo de desarrollar, probar, desplegar y mantener.

## **2. Arquitectura general**

**Usuarios**

Tablet · Computadora · Móvil

**Frontend — Next.js / React**

Interfaz · Formularios · Paneles · PWA

API REST / HTTPS

**Backend — NestJS**

Usuarios

Catálogo

Clientes

Inventario

Costos

Cotizaciones

Ventas y pagos

Producción

Entregas

Auditoría

**PostgreSQL**

Datos relacionales

**Storage S3**

Fotos y documentos

## **3. Organización del proyecto**

Recomiendo un repositorio único (*monorepo*) para mantener frontend y backend coordinados.

### **Estructura de carpetas**

```
kubomaker/
│
├── apps/
│   ├── web/                    # Next.js
│   │   ├── src/
│   │   │   ├── app/
│   │   │   ├── components/
│   │   │   ├── modules/
│   │   │   │   ├── auth/
│   │   │   │   ├── products/
│   │   │   │   ├── customers/
│   │   │   │   ├── inventory/
│   │   │   │   ├── costs/
│   │   │   │   ├── quotes/
│   │   │   │   ├── orders/
│   │   │   │   ├── payments/
│   │   │   │   ├── production/
│   │   │   │   └── deliveries/
│   │   │   ├── hooks/
│   │   │   ├── services/
│   │   │   └── lib/
│   │   └── public/
│   │
│   └── api/                    # NestJS
│       ├── src/
│       │   ├── auth/
│       │   ├── users/
│       │   ├── products/
│       │   ├── categories/
│       │   ├── customers/
│       │   ├── inventory/
│       │   ├── costs/
│       │   ├── quotes/
│       │   ├── orders/
│       │   ├── payments/
│       │   ├── production/
│       │   ├── quality/
│       │   ├── deliveries/
│       │   ├── audit/
│       │   └── common/
│       └── test/
│
├── packages/
│   ├── database/               # Prisma y migraciones
│   ├── shared/                 # Tipos y utilidades compartidas
│   └── config/                 # Configuraciones comunes
│
├── infrastructure/
│   ├── docker/
│   └── deployment/
│
├── docs/
│   ├── requirements/
│   ├── architecture/
│   └── api/
│
├── docker-compose.yml
├── package.json
└── README.md
```

Esta estructura permite trabajar cada módulo de forma independiente sin perder la integración entre ellos.

## **4. Organización del backend**

Cada módulo de NestJS tendrá una estructura uniforme:

```
inventory/
├── inventory.module.ts
├── inventory.controller.ts
├── inventory.service.ts
├── inventory.repository.ts
├── dto/
│   ├── create-material.dto.ts
│   ├── create-lot.dto.ts
│   └── inventory-movement.dto.ts
└── tests/
```

Responsabilidades:

- `module`: registra los componentes.
- `controller`: recibe las solicitudes HTTP.
- `service`: contiene las reglas de negocio.
- `repository`: encapsula las consultas de datos.
- `dto`: valida los datos recibidos.
- `tests`: pruebas unitarias y de integración.

Las operaciones críticas, como FIFO, pagos y consumo de materiales, deben implementarse en servicios transaccionales.

## **5. API REST**

Propongo utilizar el prefijo `/api/v1`.

| Módulo        | Endpoint principal   |
| ------------- | -------------------- |
| Autenticación | `/api/v1/auth`       |
| Usuarios      | `/api/v1/users`      |
| Productos     | `/api/v1/products`   |
| Categorías    | `/api/v1/categories` |
| Clientes      | `/api/v1/customers`  |
| Materiales    | `/api/v1/materials`  |
| Inventario    | `/api/v1/inventory`  |
| Costos        | `/api/v1/costs`      |
| Cotizaciones  | `/api/v1/quotes`     |
| Pedidos       | `/api/v1/orders`     |
| Pagos         | `/api/v1/payments`   |
| Producción    | `/api/v1/production` |
| Calidad       | `/api/v1/quality`    |
| Entregas      | `/api/v1/deliveries` |

Todas las operaciones deberán validar permisos, datos de entrada y reglas de negocio en el backend.

## **6. Autenticación y permisos**

Para el MVP recomiendo:

- Autenticación mediante correo y contraseña.
- Contraseñas con Argon2id o bcrypt correctamente configurado.
- Sesiones seguras mediante cookies `HttpOnly`, `Secure` y `SameSite`.
- Protección contra CSRF cuando corresponda.
- Control de permisos mediante Guards de NestJS.
- Bloqueo después de cinco intentos fallidos durante 15 minutos.
- Cierre de sesión por 30 minutos de inactividad.

Los permisos no deben depender únicamente de ocultar botones en el frontend. El backend debe verificar cada operación.

## **7. Infraestructura Docker**

Para desarrollo local propongo estos servicios:

| Servicio | Función                                      |
| -------- | -------------------------------------------- |
| web      | Aplicación Next.js                           |
| api      | Backend NestJS                               |
| db       | PostgreSQL                                   |
| storage  | Almacenamiento de archivos compatible con S3 |

En desarrollo se puede utilizar MinIO como almacenamiento local compatible con S3. En producción se puede utilizar un proveedor de almacenamiento administrado.

No recomiendo incorporar Redis, Kubernetes ni microservicios en el MVP: agregan complejidad sin una necesidad actual demostrada.

## **8. Ambientes de trabajo**

**Desarrollo**

DEV

Programación, pruebas locales y datos ficticios.

**Pruebas**

STAGING

Validación de funcionalidades, flujos y correcciones antes de publicar.

**Producción**

PROD

Sistema utilizado por el negocio con datos reales y respaldos.

Cada ambiente tendrá sus propias credenciales, base de datos y variables de configuración. Nunca se copiarán secretos de producción al repositorio.

## **9. Migraciones y control de base de datos**

Utilizaremos Prisma Migrate.

Flujo recomendado:

1. Modificar el modelo de datos en `schema.prisma`.
2. Crear una migración.
3. Revisar el SQL generado.
4. Aplicar la migración en desarrollo.
5. Ejecutar pruebas.
6. Aplicar migraciones pendientes en staging.
7. Publicar en producción con respaldo previo.

Los cambios destructivos deberán planearse cuidadosamente para no perder información.

## **10. Estrategia de pruebas**

| Tipo        | Qué valida                                   |
| ----------- | -------------------------------------------- |
| Unitarias   | Fórmulas de costos, FIFO y reglas de negocio |
| Integración | Operaciones entre servicios y PostgreSQL     |
| E2E         | Flujos completos desde la interfaz           |
| Seguridad   | Autenticación, permisos y validaciones       |

Los casos más importantes para probar desde el inicio serán:

- Consumo FIFO de varias bobinas.
- Dos trabajos intentando consumir el mismo lote.
- Pagos parciales y mixtos.
- Cálculo de costos y redondeo.
- Cambios de tarifa eléctrica.
- Conservación de cotizaciones históricas.
- Rechazo de productos en control de calidad.
- Restricciones de acceso por rol.

# **11. Orden recomendado de desarrollo**

No recomiendo desarrollar todos los módulos simultáneamente. Las dependencias sugieren este orden:

1. **Fundación técnica**

   Repositorio, Docker, PostgreSQL, Prisma, autenticación, usuarios, roles y permisos.

   Primera prioridad
2. **Catálogos y clientes**

   Productos, categorías, variantes, fotografías y clientes.
3. **Inventario y costos**

   Bobinas, FIFO, movimientos, impresoras, parámetros y cálculo de precios. El diseño de la fase está en `docs/inventario-costos.design.md`.
4. **Cotizaciones, pedidos y pagos**

   Cotizaciones PDF, conversión a pedidos, descuentos y pagos manuales.
5. **Producción y calidad**

   Órdenes de fabricación, trabajos, impresoras, tiempos y control de calidad.
6. **Productos terminados y entregas**

   Registro de existencias terminadas y flujo de entrega.
7. **Pruebas y lanzamiento**

   Pruebas integrales, seguridad, respaldos y despliegue.

## **12. Decisión técnica recomendada**

Mi recomendación es conservar esta arquitectura como propuesta base para el desarrollo del MVP:

- Monolito modular.
- Monorepo.
- Next.js + NestJS + PostgreSQL + Prisma.
- TypeScript de extremo a extremo.
- Docker.
- API REST versionada.
- PWA responsive.
- Almacenamiento externo de fotografías y documentos.

La arquitectura es suficientemente robusta para el MVP y permite incorporar funcionalidades futuras sin tener que cambiar de tecnología.

