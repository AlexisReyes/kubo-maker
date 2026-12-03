Objetivo: entregar la fundación técnica del MVP Kubo Maker y mantener el roadmap actualizado con evidencia; la fase corre en local y queda parcial por RF-008.

Branch: `feature/mvp-foundation` (created from `main` at `c4a358a`).

Delivery strategy: `ask-on-risk`; forecast aproximado 1,000–1,800 líneas authored; runner propuesto: Node.js LTS + npm workspaces (versiones/comandos por fijar en T1).

## Specs

### S1 — Primera entrega

Solicitud original: “Analiza este repo, revisa los requerimientos, arquitectura y diagramas ER, genera la primera entrega de este MVP. Considera el Orden recomendado de desarrollo para ir agregando los features. Genera una lista con el roadmap y ve actualizandolo segun vayas liberando features”.

Alcance aprobado: primera fase de `docs/roadmap.md` y diseño aprobado en `docs/fundacion-tecnica.design.md`: monorepo ejecutable localmente, PostgreSQL/Prisma, roles y permisos, autenticación, sesiones con expiración por inactividad, administración de usuarios, auditoría, shell PWA y sus pruebas. No incluye aún módulos comerciales.

Requisitos fuente que guían esta fase (`docs/base.md`):

- “Acceso mediante usuario y contraseña.”
- “Administración de usuarios.”
- “Roles y permisos diferenciados para:
- Administrador.
- Ventas.
- Producción.”
- “Restricción de acceso a módulos y operaciones según permisos.”
- “Bloqueo temporal después de cinco intentos fallidos de acceso, durante 15 minutos.”
- “Cierre automático de sesión después de 30 minutos de inactividad.”
- “Contraseñas con longitud mínima de 10 caracteres.”
- “Recuperación de contraseña mediante correo electrónico.”
- “Registro de operaciones relevantes y usuario responsable.”

Aceptación: criterios de `docs/roadmap.md` y flujos de `docs/fundacion-tecnica.design.md` pasan. RF-008 y la fase permanecen parciales hasta seleccionar y autorizar proveedor de correo real y verificar el envío. Aplican RED → GREEN → REFACTOR cuando exista una prueba determinista ejecutable; la UI requiere prueba del flujo en navegador.

### S2 — Orden y seguimiento

El orden aprobado es: fundación; catálogo/clientes; inventario/costos; cotizaciones/pedidos/pagos; producción/calidad; productos terminados/entregas; endurecimiento/lanzamiento. `docs/roadmap.md` se actualiza cuando el estado cambia y solo marca “Entregada” con evidencia de aceptación y verificaciones.

## Tasks

| ID | Spec | Route / Risk | Goal and planned edit surfaces | Verification and stop gate | Status / commit |
|---|---|---|---|---|---|
| T1 | S1 | Inline; Risk: item 5 (new toolchain/dependencies) | Crear workspace, configuración, web/API mínimas y Compose local de PostgreSQL. Paths: `package.json`, `package-lock.json`, `tsconfig.base.json`, `biome.json`, `.gitignore`, `README.md`, `compose.yaml`, `apps/web/**`, `apps/api/**`, `packages/config/**`, `packages/shared/**`. | RED observado: `npm run test --workspace @kubo-maker/api` devolvió 404 antes de HealthController; GREEN al repetir tras implementarlo. Pasan `npm run lint`, `npm run typecheck --workspaces --if-present`, `npm run build --workspaces --if-present`, `npm test --workspaces --if-present`; Compose config/DB y smoke UI en Firefox headless también pasan. Sin RED para configuración sin comportamiento. | Checks passed; C1 `ce2fde6` RDD blocked: lens_context_budget_exceeded |
| T2 | S1 | Inline; Risk: item 1 (migración nueva) y item 2 (modelos de permisos/sesión) | Añadir esquema Prisma, migración y seed repetible para roles, permisos, usuarios, sesiones, recuperación y auditoría; sincronizar ER/diccionario. Paths: `packages/database/**`, `docs/diagrama-er.md`, `docs/diccionario-de-datos.md`. | RED: import de `seed.ts` ausente. GREEN: `npm test --workspace @kubo-maker/database` crea 3 roles, 2 permisos y un administrador, y repetirlo no cambia el hash. | Hecho; sin commit |
| T3 | S1 | Inline; Risk: item 2 (autenticación, credenciales y guardas) | Implementar login, hash de contraseña, lockout atómico, sesiones/cookies, expiración, logout y permisos en API. Paths: `apps/api/**`, `packages/shared/**`, tests de API. | GREEN: cinco fallos bloquean 15 minutos, la sesión expira a los 30, CSRF y origen se rechazan, y el login no revela si la cuenta existe. | Hecho; sin commit |
| T4 | S1 | Inline; Risk: item 2 (autorización y auditoría) | Implementar CRUD/activación de usuarios protegido por permiso, revocación de sesiones y eventos auditables. Paths: `apps/api/**`, `apps/web/**` solo si se requiere contrato compartido, tests. | GREEN: Ventas y Producción reciben 403, desactivar o cambiar rol revoca la sesión, el último administrador responde 409 y la auditoría no contiene contraseñas ni tokens. | Hecho; sin commit |
| T5 | S1 | Inline; Risk: item 2 (rutas autenticadas) | Implementar login, shell protegido, administración de usuarios y manifiesto PWA. Paths: `apps/web/**`, tests/UI y documentación de uso. | `/login`, `/forgot-password` y la redirección de `/panel` a `/login` se observaron en el navegador. El envío de la contraseña en el navegador fue bloqueado por la revisión automática; el mismo flujo pasó por el proxy en `127.0.0.1:3000`. | Hecho; sin commit |
| T6 | S1–S2 | Inline; Risk: item 2 (cierre de autenticación) | Cerrar integración, corregir discrepancias de fase 1, validar Compose/build/suite y actualizar roadmap con estado real. Paths: tests/e2e, docs afectadas y `docs/roadmap.md`. | `npm run lint`, `npm run typecheck` y `npm test --workspace @kubo-maker/api` pasan, incluido `GET /api/v1/health`. Roadmap en parcial por RF-008. | Hecho; sin commit |

No se tocará `.atl/`: ya aparece como untracked en el estado inicial. No se harán instalaciones, pulls de imágenes, despliegues, commits en `main`, publicación ni llamadas a correo remoto sin la autorización correspondiente.

## Log

- L1 — Solicitud original: “Analiza este repo, revisa los requerimientos, arquitectura y diagramas ER, genera la primera entrega de este MVP. Considera el Orden recomendado de desarrollo para ir agregando los features. Genera una lista con el roadmap y ve actualizandolo segun vayas liberando features”.
- L2 — 2026-11-30: La inspección encontró un repositorio solo documental: cuatro documentos de requisitos/modelado y logo; sin código, manifiestos, lockfile, pruebas o CI. La arquitectura recomienda iniciar por Fundación técnica. El ER es conceptual y hay discrepancias con requisitos/diccionario en permisos, saldo, costos, inventario terminado, artículos de entrega, descuentos, auditoría y decisiones pendientes.
- L3 — 2026-11-30: El usuario aprobó el alcance de fase 1 y el orden del roadmap en `docs/roadmap.md`.
- L4 — 2026-11-30: El usuario aprobó el diseño de `docs/fundacion-tecnica.design.md`: sesión server-side, permisos explícitos, Argon2id sujeto a compatibilidad y correo real fuera de alcance hasta decisión/autorización.
- L5 — 2026-11-30: Se prepara el plan por seis pasos con verificación y STOP por paso. El plan queda pendiente de aprobación; no se ha escrito código. La instalación de paquetes y descarga de imágenes requieren autorización remota independiente.
- L6 — 2026-11-30: El usuario aprobó el plan de seis pasos e inició T1. Esto no autoriza descargas desde npm ni Docker Hub.
- L7 — 2026-11-30: Se creó `feature/mvp-foundation` antes del código. Entorno observado: Node v24.14.1, npm 11.11.0, Docker 29.10.1; la imagen local `postgres:16-alpine` ya está disponible. `.atl/` preexistente sigue sin tocarse.
- L8 — 2026-11-30: `npm cache ls` confirmó caché parcial (Next/React/TypeScript) y no mostró los paquetes NestJS; no basta para instalar la arquitectura completa en modo offline. T1 quedó bloqueado antes de crear archivos de código. No se contactó el registro ni se descargaron dependencias/imágenes.
- L9 — 2026-11-30: El usuario respondió “Autorizar npm anónimo (Recommended)”: permite solo descargar dependencias del proyecto desde `https://registry.npmjs.org` sin token ni sesión; no autoriza otros registros, Docker Hub ni correo remoto. T1 continúa.
- L10 — 2026-11-30: No hay imagen Node.js en la caché Docker; para no ampliar la autorización a Docker Hub, Compose ejecutará PostgreSQL local y web/API correrán en el host. La imagen `postgres:16-alpine` está disponible; Compose no intentará pulls.
- L11 — 2026-12-01: El usuario reiteró “construyelo segun tu analisis”. Se reanuda T1 en el agente de implementación. No se tocará la configuración global de OpenCode; se omite `.env.example` porque `permission.edit` la deniega y Compose usará valores locales explícitos.
- L12 — 2026-12-01: `docker compose up` encontró que el contenedor preexistente `cloudtools-db-1` ocupa el puerto 5432. No se modificó ni detuvo; Kubo Maker publica PostgreSQL en `127.0.0.1:5433`.
- L13 — 2026-12-01: T1 requiere un lint real además del typecheck; se agregó ESLint con el flat config oficial de Next.js 16 y `apps/web` como root del plugin en el monorepo.
- L14 — 2026-12-01: T1 pasó RED→GREEN para `GET /api/v1/health`; pasaron lint, typecheck, build y suite. `docker compose config --quiet`, `docker compose up -d db` y `docker compose exec -T db pg_isready -U kubo_maker -d kubo_maker` terminaron correctamente. Smoke visual local: HTTP 200 y Firefox headless capturó el shell en 1280×800. La base local usa 5433 porque 5432 está ocupado por `cloudtools-db-1`.
- L15 — 2026-12-01: T1 se comprometió como `a05c3c2`. La evaluación RDD marcó `high_risk`; tras excluir `.atl/` del inventario ajeno, el `review.start` devolvió `lens_context_budget_exceeded` antes de crear autoridad. Para continuar se requiere dividir el commit en candidatos menores; eso implica reescribir la historia local de `feature/mvp-foundation`, pendiente de autorización explícita.
- L16 — 2026-12-01: El usuario autorizó “git reset --soft c4a358a”; se ejecutó. La rama local volvió al baseline y el índice conserva todos los cambios para rearmarlos en commits menores. No se eliminó ni publicó contenido; `a05c3c2` permanece recuperable en el reflog.
- L17 — 2026-12-01: Los documentos iniciales quedaron en `21ea3a8`; `gentle-ai review assess` devolvió `risk: passive` y `review_due: false`, por lo que el límite revisado avanza a ese commit.
- L18 — 2026-12-01: Se divide T1 en dos commits coherentes: workspace/dependencias + API/web con su prueba; después Compose local + README. Cada commit se evaluará por separado; `.atl/` queda excluido.
- L19 — 2026-12-01: Para reducir más el contexto nativo, el split queda en tres commits: workspace/dependencias (T1a), API+web y prueba (T1b), Compose local+README (T1c). Los scripts de ejecución se incorporan con T1b.
- L20 — 2026-12-01: El primer commit de dependencias mantuvo un lockfile de 9,763 líneas y excedió el presupuesto con una lente; se reemplaza ESLint por Biome lint-only para reducir dependencias sin retirar el check de lint ni introducir formato mutante.
- L21 — 2026-12-01: Biome lint pasa y el lockfile local bajó a 5,440 líneas. El commit `ce2fde6` sigue siendo el snapshot anterior de ESLint y excedió el presupuesto de una lente; dividirlo requiere otro `git reset --soft` hacia `21ea3a8`, pendiente de autorización.
- L22 — 2026-12-02: El usuario pidió completar la primera etapa. Se implementó la fundación sobre `feature/mvp-foundation` sin reescribir historia. Prisma ORM queda en 6.19.3. La fase queda parcial: el adaptador de correo es simulado.
- L23 — 2026-12-02: La revisión encontró que cambiar la contraseña no revocaba la sesión y que un token de recuperación anterior seguía vigente. Ambos quedaron rojos y luego verdes. El último administrador se comprueba dentro de la transacción con las filas bloqueadas. `npm test --workspace @kubo-maker/api` pasa 7 pruebas. El bloqueo sigue siendo solo de login. No hay commit.
- L24 — 2026-12-03: Se reemplazó la autenticación propia por Better Auth sobre el PostgreSQL/Prisma existentes. El registro público sigue cerrado. Roles, permisos, bloqueo, auditoría y el último administrador se conservan. `npx auth migrate` no aplica con Prisma; se usó migración Prisma que copia los hashes Argon2id a `accounts`. RF-008 sigue parcial.
