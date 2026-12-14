# Despliegue y operación local → staging → producción

Este documento describe el contrato de ambientes para RNF-006, RNF-011 y RNF-012. No autoriza un host remoto, un certificado real ni un proveedor de correo.

## Ambientes

| Ambiente | Uso | Plantilla | Notas |
|---|---|---|---|
| Desarrollo | Programación en el host | `.env.example` | HTTP local; Compose solo PostgreSQL; `API_LISTEN_HOST=0.0.0.0` opcional. |
| Pruebas (staging) | Validación antes de publicar | `.env.staging.example` | Placeholders; `NODE_ENV=production` con secretos propios. |
| Producción | Datos reales del negocio | `.env.production.example` | Placeholders; respaldo antes de migrar. |

Cada ambiente tiene base de datos, directorio de archivos y secretos propios. Nunca se versionan secretos reales.

## Arranque endurecido

Con `NODE_ENV=production` el API (`apps/api/src/main.ts`) y Next (`apps/web/src/instrumentation.ts`) rechazan:

- `COOKIE_SECURE` distinto de `true`
- `BETTER_AUTH_URL` sin `https://`
- `BETTER_AUTH_SECRET` corto o igual al placeholder de ejemplo
- `DATABASE_URL` con la clave local `kubo_maker_local_only`
- `KUBO_STORAGE_DIR` relativo o bajo `/tmp`
- `WEB_ORIGINS` con `localhost` / `127.0.0.1` o sin `https://`
- `API_LISTEN_HOST` distinto de `127.0.0.1`

## HTTPS

TLS lo termina un proxy inverso delante de Next.js. Ejemplo de Caddy:

```caddyfile
app.example.com {
  reverse_proxy 127.0.0.1:3000
}
```

Next reescribe `/api/v1/*` hacia `API_URL` (por defecto `http://127.0.0.1:4000`). El API escucha solo en loopback en producción. El perfil `production` de Compose arranca esa imagen. `docker compose up -d db` sigue siendo solo PostgreSQL, con `pull_policy: never`. Compose no añade el proxy.

## Imagen de producción

Web y API comparten un contenedor. El guard de producción exige `API_LISTEN_HOST=127.0.0.1`, así que el API no es alcanzable desde otro contenedor. Next es el único proceso publicado. TLS lo sigue terminando el proxy inverso del host, por ejemplo Caddy hacia `127.0.0.1:3000`.

La imagen de producción se construye en GitHub Actions (job `image` en `.github/workflows/verify.yml`) y se publica en GHCR como `ghcr.io/alexisreyes/kubo-maker:prod` (también `sha-<commit>` para rollback). Plataforma: `linux/amd64`. Compose apunta a esa imagen con `pull_policy: always`. El servidor no compila; solo hace pull. El `build:` del servicio `app` queda para recuperación local, no para el flujo habitual de publicación.

Next guarda las rewrites en el build. La imagen fija `API_URL=http://127.0.0.1:4000` al construirla. Dentro del contenedor el API usa el puerto 4000; Next usa `PORT` (3000 si no se define). No publiques el 4000.

`DATABASE_URL` tiene que apuntar a un Postgres alcanzable desde la red del contenedor. Ahí `127.0.0.1` es el propio contenedor, no el host. Al arrancar web y API, la clave local `kubo_maker_local_only` sigue rechazada. `migrate` y `npm run db:seed` no ejecutan ese guard: usan el `DATABASE_URL` que reciban.

Copia `.env.production.example` a `.env.production` (está en `.gitignore`) y completa los secretos. Compose publica Next solo en `127.0.0.1:3000` y fija `PORT`, `API_URL`, `API_LISTEN_HOST` y `KUBO_STORAGE_DIR` para que coincidan con el volumen. Esas claves del servicio pisan las del archivo. El volumen es `kubo_maker_production_storage`, montado en `/var/lib/kubo-maker/production/storage`.

`DATABASE_URL` sale del archivo de entorno. No debe usar la clave local ni `127.0.0.1` del contenedor. El servicio `app` no depende de `db`: el Postgres de desarrollo no es la base de producción. `.env.production` se queda en el servidor; no va en la imagen ni en el repo.

### Configurar GHCR (una vez)

1. Antes de hacer el repositorio público, confirma que el historial no tenga secretos. Los `.env` reales están en `.gitignore`; en el repo solo hay plantillas.
2. Settings del repo → General → Danger zone → Change visibility → Public. Hasta entonces los minutos de Actions salen del cupo incluido del plan Free.
3. Settings → Actions → General → Workflow permissions → **Read and write permissions**. Si queda en solo lectura, el `GITHUB_TOKEN` no puede subir a GHCR. No hace falta un PAT para publicar.
4. El primer push a `main` crea el paquete. En el perfil de GitHub: Packages → `kubo-maker` → Package settings → Change visibility → **Public**, y enlázalo al repo si GitHub no lo enlazó. Mientras el paquete sea privado, `docker pull` en el servidor responde access denied.
5. GHCR no cobra hoy almacenamiento ni transferencia de imágenes de contenedor. El cupo de almacenamiento del Free es para artefactos y otros tipos de paquete.

### Pull en el servidor

Con el paquete público no hace falta `docker login`.

```bash
cd /opt/kubo-maker
docker compose --profile production pull app
docker compose --profile production run --rm app migrate
docker compose --profile production up -d app
```

Para volver a un commit concreto: `docker pull ghcr.io/alexisreyes/kubo-maker:sha-<commit>` y arrancar esa etiqueta (ajusta `image:` en Compose o usa `docker run` / retag local).

Si el paquete queda privado, el servidor necesita un PAT con `read:packages`:

```bash
echo "$GHCR_READ_TOKEN" | docker login ghcr.io -u AlexisReyes --password-stdin
```

La ruta de storage se canonicaliza antes de crear el directorio; si resuelve a `/` o dentro de `/tmp`, el arranque se detiene. El directorio queda escribible por `node` (uid 1000). El proceso de la aplicación corre con ese usuario. El healthcheck y `docker compose exec` siguen como root, porque el entrypoint necesita crear el directorio antes de soltar privilegios. El healthcheck pide `/api/v1/health` a Next, así que falla si cualquiera de los dos procesos no responde.

El primer administrador usa `KUBO_ADMIN_EMAIL` y `KUBO_ADMIN_PASSWORD` en `.env.production`. La contraseña tiene que tener al menos 10 caracteres. No la pongas en la línea de comandos: quedaría visible en la lista de procesos.

```bash
docker compose --profile production run --rm app npm run db:seed
```

## Orden de publicación

1. Respaldo de base y archivos (`npm run backup`).
2. Aplicar migraciones pendientes en el ambiente destino.
3. Arrancar con `docker compose --profile production up -d app` o, fuera de Docker, ambos procesos con la plantilla de ambiente correspondiente.
4. Verificar login, un flujo comercial y un flujo de taller.
5. Confirmar que el proxy sirve HTTPS y que las cookies llegan con `Secure`.

## Respaldos

- `npm run backup -- --database kubo_maker --storage-dir "$KUBO_STORAGE_DIR" --output-dir ./backups/<stamp>`
- En local usa `pg_dump` dentro del contenedor Compose. Con `KUBO_DB_MODE=tcp` (CI) usa el cliente PostgreSQL 16 del host, la misma versión mayor que `postgres:16`. Empaqueta también el directorio de storage.
- `npm run restore -- --database <name> --backup-dir ./backups/<stamp> --storage-dir "$KUBO_STORAGE_DIR"`
- Restaurar `kubo_maker` exige `--allow-primary`.
- El ensayo automatizado usa `kubo_maker_restore_drill` y no toca la base de desarrollo.

Ejemplo de cron (no instalado por este repositorio):

```cron
0 2 * * * cd /opt/kubo-maker && npm run backup -- --database kubo_maker --storage-dir /var/lib/kubo-maker/production/storage --output-dir /var/backups/kubo-maker/$(date -u +\%Y\%m\%d)
```

El calendario real en el host de producción queda pendiente hasta que exista un destino autorizado.

## Verificación continua

- Local: `npm run verify` (lint, typecheck, test).
- GitHub Actions (`.github/workflows/verify.yml`), en push a `main`, pull requests y `workflow_dispatch`:
  - `lint-typecheck`: `npm run lint` y `npm run typecheck`
  - `test`: Postgres 16 de servicio, cliente PostgreSQL 16, migraciones y `npm test`
  - `image`: construye la imagen `linux/amd64` tras los dos jobs anteriores; en push a `main` la publica en GHCR (`:prod` y `:sha-<commit>`)

## Parciales

- HTTPS real frente a un host y certificado autorizados.
- Calendario de respaldos instalado en el servidor de producción.
- RF-008 (correo real). La fase 6 quedó verificada en local.
