# Diseño técnico: endurecimiento y lanzamiento

**Estado:** verificada en local. La fase cierra RNF-005 a RNF-014 sobre el código ya entregado. Quedan parciales el HTTPS real frente a un host autorizado, el calendario de respaldos en producción y cualquier proveedor externo.

**Alcance:** séptima entrega de `docs/roadmap.md`. No incluye productos terminados ni entregas (fase 6).

**Riesgo:** alto por el guard de arranque en producción (seguridad) y por el workflow de verificación (entorno de entrega). Sin migraciones ni cambios de datos persistidos.

## Decisiones de diseño

| Decisión | Propuesta | Motivo |
|---|---|---|
| Almacenamiento | Se mantiene `KUBO_STORAGE_DIR` local; fotos en `products/` y PDF en `documents/quotes/`. | Misma restricción de fases anteriores: sin MinIO/S3 no autorizado. RNF-005 ya se cumple. |
| Respaldo | `pg_dump` custom vía `docker compose exec db` más un archivo del directorio de storage. | No exige `pg_dump` en el host; reutiliza la imagen Postgres del Compose. |
| Restauración | Script con nombre de base explícito; rechaza `kubo_maker` salvo `--allow-primary`. Ensayo en `kubo_maker_restore_drill`. | Evita pisar la base de desarrollo por error. |
| HTTPS | TLS lo termina un proxy inverso documentado delante de Next.js. El proceso no abre puertos TLS propios. | RNF-006 sin certificado real ni proveedor; el guard exige `https://` y `COOKIE_SECURE=true` cuando `NODE_ENV=production`. |
| Bind del API | En producción el API escucha solo en `127.0.0.1`. | Next reescribe `/api/v1` al API local; no hay puerto público del NestJS. |
| Compose | Solo PostgreSQL; `pull_policy: never` no cambia. Sin servicio de proxy ni storage en Compose. | Evita pulls no autorizados y mantiene el layout local. |
| Ambientes | `.env.example` (dev), `.env.staging.example` y `.env.production.example` con placeholders. | RNF-012 sin secretos versionados. |
| CI | Workflow de GitHub Actions con Postgres de servicio y `lint`/`typecheck`/`test`. No se declara verificado en GitHub. | RNF-014 y contrato de entornos; el push sigue siendo decisión humana. |
| Flujo crítico | Una prueba API que une acceso por rol, FIFO concurrente, pago parcial, snapshot de cotización, rechazo de calidad y auditoría limpia. Se detiene en calidad. | Cubre la sección 10 de la arquitectura sin inventar la fase 6. |
| Validación | No se unifica a un esquema compartido. | RNF-008 ya está cubierto por los validadores del API y los controles HTML. |

## Controles de producción

Con `NODE_ENV=production` el proceso no arranca si falta cualquiera de estas condiciones:

- `COOKIE_SECURE=true`
- `BETTER_AUTH_URL` con esquema `https://`
- `BETTER_AUTH_SECRET` de al menos 32 caracteres y distinto del placeholder de ejemplo
- `DATABASE_URL` sin la clave local `kubo_maker_local_only`
- `KUBO_STORAGE_DIR` absoluto y fuera de `/tmp`
- `WEB_ORIGINS` sin `localhost` ni `127.0.0.1`
- bind del API en `127.0.0.1` (variable `API_LISTEN_HOST` o equivalente)

Desarrollo y `NODE_ENV=test` no aplican el guard. Cabeceras `X-Content-Type-Options`, `Referrer-Policy` y `X-Frame-Options` en API y web; `Strict-Transport-Security` solo cuando el guard de producción está activo.

## Scripts

- `npm run backup` → `scripts/backup.mjs`
- `npm run restore` → `scripts/restore.mjs` (exige `--database` y, para la primaria, `--allow-primary`)
- `npm run verify` → lint, typecheck y test

## Verificación

- Shared: políticas del guard de producción.
- Ensayo de respaldo: crear `kubo_maker_restore_drill`, respaldar, destruir, restaurar, comprobar fila y archivo.
- API: `critical-flows.test.mjs` sobre base de prueba dedicada.
- Suite existente: `npm run lint`, `npm run typecheck`, `npm test`.
- Sin cambios de pantallas: no aplica prueba de navegador.

## Referencias

- Roadmap fase 7: `docs/roadmap.md`
- Requisitos: RNF-005 a RNF-014 en `docs/base.md`
- Arquitectura: secciones 8–10 y orden 7 en `docs/arquitectura-tecnica.md`
- Despliegue: `docs/despliegue.md`
