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

Next reescribe `/api/v1/*` hacia `API_URL` (por defecto `http://127.0.0.1:4000`). El API escucha solo en loopback en producción. Compose no añade el proxy ni imágenes nuevas; `pull_policy: never` se mantiene.

## Orden de publicación

1. Respaldo de base y archivos (`npm run backup`).
2. Aplicar migraciones pendientes en el ambiente destino.
3. Arrancar API y web con la plantilla de ambiente correspondiente.
4. Verificar login, un flujo comercial y un flujo de taller.
5. Confirmar que el proxy sirve HTTPS y que las cookies llegan con `Secure`.

## Respaldos

- `npm run backup -- --database kubo_maker --storage-dir "$KUBO_STORAGE_DIR" --output-dir ./backups/<stamp>`
- En local usa `pg_dump` dentro del contenedor Compose; con `KUBO_DB_MODE=tcp` (CI) usa el cliente PostgreSQL del host. Empaqueta también el directorio de storage.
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
- GitHub Actions: `.github/workflows/verify.yml` con Postgres de servicio. El archivo está en el repositorio; su ejecución remota no se declara verificada hasta que haya un push autorizado.

## Parciales

- HTTPS real frente a un host y certificado autorizados.
- Calendario de respaldos instalado en el servidor de producción.
- RF-008 (correo real) y la fase 6 (productos terminados y entregas).
