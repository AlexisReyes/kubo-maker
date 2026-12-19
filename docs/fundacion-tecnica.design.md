# Diseño técnico: fundación del MVP

**Estado:** implementado en local. La recuperación de contraseña usa un adaptador simulado; RF-008 sigue parcial hasta elegir y autorizar un proveedor real.

**Alcance:** primera entrega aprobada en `docs/roadmap.md`; no inicia módulos comerciales.

**Riesgo:** alto, item 2 (autenticación y autorización).

## Decisiones de diseño

| Decisión | Propuesta | Motivo |
|---|---|---|
| Identificador de acceso | Email y contraseña. | Arquitectura y diccionario de datos ya usan email; “usuario” en RF-001 no define otro identificador. |
| Roles por usuario | Un rol por usuario, como define `users.role_id`. | Mantiene compatibilidad con el diccionario existente. |
| Sesiones | Better Auth con sesiones en PostgreSQL y cookies HttpOnly; `expiresIn` de 7 días con renovación al usar la sesión desde el navegador, como máximo una vez al día. | La API valida la sesión sin renovarla, para que la cookie renovada llegue al navegador. |
| Librería de autenticación | Better Auth (`better-auth`) sobre el PostgreSQL/Prisma existentes; registro público deshabilitado. | Evita mantener login, recuperación y cookies a mano, sin abrir el alta libre de cuentas. |
| Permisos | Catálogo `permissions` y relación `role_permissions`; el API autoriza por permiso, no por texto del rol. En esta fase, solo Administrador recibe permisos de administración de usuarios. | Cubre el vacío del ER/diccionario sin inventar permisos para módulos aún no construidos. |
| Hash de contraseñas | Argon2id, sujeto a comprobar compatibilidad de runtime y librería antes de implementar. | La arquitectura permite Argon2id o bcrypt; se elige una opción resistente a ataques offline. |
| Correo de recuperación | Puerto de correo con adaptador simulado local y en pruebas; no se integra ni se invoca un proveedor remoto en esta fase. El token vence a los 30 minutos. RF-008 y la fase quedan parciales hasta seleccionar y autorizar un proveedor real y verificar la entrega. | El proveedor no está decidido y el acceso remoto requiere autorización independiente. |
| Permisos de esta fase | `users.manage` y `audit.read`, asignados solo a Administrador. | Cubre administración de usuarios y la consulta de auditoría sin inventar permisos de módulos comerciales. |
| Consulta de auditoría | `GET /api/v1/audit-logs`, protegido por `audit.read`. | Cierra el hallazgo de acceso a `audit_logs` dentro de la fase 1. |
| Último administrador | No se puede desactivar ni cambiar el rol del último administrador activo. | Evita dejar el sistema sin una cuenta capaz de administrar usuarios. |
| ORM | Prisma ORM 6.19.3 con el flujo clásico de `schema.prisma` y Prisma Migrate. | Prisma 7 mueve la URL a `prisma.config.ts` y exige un adaptador de driver; esta fase conserva el flujo descrito en la arquitectura. |
| Bootstrap inicial | Seed idempotente de roles/permisos; cuenta Administrador creada mediante variables de entorno locales, sin credenciales por defecto ni secretos versionados. | Permite iniciar el sistema sin incluir contraseñas predeterminadas en el repositorio. |

Estas son propuestas técnicas derivadas de la documentación, no requisitos nuevos. Si se aprueba el diseño, se reflejarán en el esquema y en los documentos de datos.

## Límites de componentes

| Componente | Responsabilidad en esta fase |
|---|---|
| `apps/web` | Next.js: handler Better Auth en `/api/auth`, login/recuperación con el cliente React, shell protegido, administración de usuarios y manifiesto PWA. |
| `apps/api` | NestJS: API `/api/v1`, resolución de sesión vía Better Auth, permisos, usuarios, CSRF de mutaciones y auditoría. Sigue siendo la autoridad de autorización. |
| `packages/auth` | Instancia compartida de Better Auth, hash Argon2id, adaptador de correo simulado y reglas de bloqueo. |
| `packages/database` | Prisma: esquema, migraciones, seed y acceso PostgreSQL usados por web y API. |
| `packages/shared` | Tipos y contratos compartidos por web y API, sin duplicar reglas de autorización. |
| `packages/config` | Configuración común de TypeScript y herramientas del monorepo. |
| `compose.yaml` / `infrastructure/docker` | Docker Compose para PostgreSQL local; web y API se ejecutan en el host con Node.js. No despliega ni publica servicios. |

La web se comunica con el API en el mismo origen mediante `/api/v1`. Next.js verifica la sesión para renderizar rutas protegidas; cada operación sigue validándose en NestJS. PostgreSQL no se expone a la web.

La imagen `postgres:16-alpine` está disponible localmente, pero no hay imagen Node.js en la caché Docker. Para evitar un pull no autorizado desde Docker Hub, esta primera configuración ejecuta web/API en el host y configura `pull_policy: never` para PostgreSQL.

## Modelo de datos de la fase

- `roles`: Administrador, Ventas y Producción; identificador, nombre único, descripción y fecha de creación.
- `permissions`: clave única y descripción para operaciones protegibles.
- `role_permissions`: relación única por par rol-permiso.
- `users`: rol único, nombre, email único, verificación de email, estado activo, intentos fallidos, bloqueo, último acceso y timestamps. La contraseña ya no vive en esta tabla.
- `accounts`: cuentas Better Auth; la contraseña Argon2id queda en filas `provider_id = credential`.
- `sessions`: token de Better Auth, vencimiento, metadatos opcionales de red y usuario.
- `verifications`: tokens de recuperación y verificación de Better Auth.
- `audit_logs`: actor nullable, acción, tipo/ID de entidad nullable, datos anterior/nuevo sanitizados y fecha. Los campos nullable permiten registrar intentos sin usuario autenticado; no se guardan contraseñas, cookies ni tokens.

La fase actualizará `docs/diagrama-er.md` y `docs/diccionario-de-datos.md` para representar permisos, sesiones y recuperación. También corregirá la discrepancia entre la tabla de auditoría descrita y sus casos de uso. Las decisiones para pedidos, costos e inventario terminado quedan fuera del modelo de esta fase.

## Flujos y API

### Autenticación

1. `POST /api/auth/sign-in/email` (Better Auth) valida email y contraseña, aplica el bloqueo propio y crea la sesión.
2. Better Auth coloca la cookie de sesión `HttpOnly`; el registro público permanece deshabilitado.
3. Las solicitudes a `/api/v1` reenvían esa cookie; Nest llama a `auth.api.getSession` y carga rol/permisos en Prisma.
4. `GET /api/v1/auth/me` devuelve la identidad y permisos necesarios para la interfaz.
5. `POST /api/auth/sign-out` cierra la sesión de Better Auth.
6. La recuperación usa `/api/auth/request-password-reset` y `/api/auth/reset-password` con el adaptador simulado. La respuesta no revela si el email existe.

### Administración

- `GET /api/v1/users`: listar usuarios.
- `POST /api/v1/users`: crear usuario.
- `PATCH /api/v1/users/:id`: actualizar datos/rol.
- `PATCH /api/v1/users/:id/active`: activar o desactivar.
- Todas las rutas de administración requieren el permiso de gestión de usuarios. No se elimina físicamente un usuario.

La modificación de rol, el cambio de contraseña o la desactivación revocan las sesiones para que el cambio surta efecto de inmediato. Emitir o consumir un token de recuperación invalida los demás tokens vigentes de esa cuenta. El API valida DTOs, estados y permisos en cada operación. La comprobación del último administrador corre dentro de la misma transacción, con las filas de administradores activos bloqueadas.

## Controles de seguridad y consistencia

- Respuesta de login genérica para no revelar si una cuenta existe; la contraseña se compara contra un hash Argon2id.
- Actualización atómica de intentos fallidos y `locked_until` para que solicitudes concurrentes no evadan el umbral de cinco intentos.
- Cookie `HttpOnly`, `SameSite=Lax` y `Secure` en entornos HTTPS; el modo local HTTP no se considera configuración de producción.
- Validación de origen y token CSRF en operaciones que cambian estado; API y web se sirven bajo el mismo origen.
- Guards de NestJS aplican autenticación y permisos en el servidor. La protección visual de rutas no se considera un control de seguridad.
- Auditoría de cambios de usuarios, roles, bloqueo y eventos de autenticación acordados. Los payloads se sanitizan antes de persistirse.
- Migraciones, seed y pruebas usan estado aislado local. No se envían correos ni se accede a servicios remotos.

## Verificación prevista

- Unitarias: política de contraseña, incremento/reset de intentos, bloqueo, expiración/revocación de sesión y decisión de permisos.
- Integración: migraciones/seed repetibles; login válido/inválido; quinto intento bloquea; sesión expirada por inactividad; acceso de Ventas/Producción a administración denegado; creación/desactivación de usuarios y auditoría persistida.
- UI: iniciar sesión, navegar al shell protegido y administrar usuarios con estados vacío/error.
- Entrega local: `docker compose up`, health checks, migraciones, seed, lint, pruebas y build.
- Recuperación: flujo cubierto con adaptador de correo falso; RF-008 y la fase no se declaran entregados sin integración autorizada y envío real verificado.

## Referencias técnicas

- Next.js App Router, cookies y autenticación: [Authentication](https://nextjs.org/docs/app/guides/authentication), [cookies](https://nextjs.org/docs/app/api-reference/functions/cookies).
- NestJS, autenticación y autorización: [Authentication](https://docs.nestjs.com/security/authentication), [Authorization](https://docs.nestjs.com/security/authorization).
- Prisma, transacciones: [Transactions and batch queries](https://www.prisma.io/docs/orm/prisma-client/queries/transactions).

La implementación usa Node.js 24, npm workspaces, Next.js 16, NestJS 11 y Prisma ORM 6.19.3.
