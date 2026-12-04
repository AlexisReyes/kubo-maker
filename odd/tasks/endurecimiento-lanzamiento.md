Objetivo: verificar RNF-005–RNF-014 en local con guard de producción, respaldos, flujo crítico hasta calidad y despliegue documentado; la fase queda verificada en local, parcial por HTTPS real y calendario de respaldos.

Branch: `feature/endurecimiento-lanzamiento` (from `main` at `c078668`).

Delivery strategy: `ask-on-risk`; forecast aproximado 800–1,200 líneas authored; runner: Node.js 24 + npm workspaces; pruebas con Compose PostgreSQL.

## Specs

### S1 — Alcance de endurecimiento

Solicitud original: “Implementa ahora el punto del roadmap para: Endurecimiento y lanzamiento” y el plan aprobado: guard de configuración de producción, respaldos verificables de base y archivos, una prueba del flujo crítico ya construido, y el despliegue documentado. Sin proveedor externo, sin la fase 6 y sin publicar a un host real.

Requisitos fuente (`docs/base.md`):

- “Almacenamiento separado para fotografías y documentos.”
- “Comunicación segura mediante HTTPS.”
- “Contraseñas almacenadas mediante algoritmos de hash seguros.”
- “Validaciones de datos en frontend y backend.”
- “Control de permisos en backend.”
- “Registro de operaciones relevantes para auditoría.”
- “Respaldos periódicos de base de datos y archivos.”
- “Ambientes separados de desarrollo, pruebas y producción.”
- “Control de versiones del código fuente.”
- “Pruebas automatizadas para operaciones críticas.”

Aceptación: diseño en `docs/endurecimiento-lanzamiento.design.md`; guard, cabeceras, scripts de respaldo, prueba crítica, docs de despliegue y workflow. Roadmap: verificada en local, no “Entregada”.

### S2 — Fuera de alcance

Fase 6 (RF-100–RF-110). MinIO/S3, correo real, certificado real, publicación del servicio. Reescritura de validadores a esquema compartido. Marcar la fase como entregada.

## Tasks

| ID | Spec | Route / Risk | Goal | Status |
|---|---|---|---|---|
| T1 | S1 | inline; Risk: none (docs) | Diseño y tracker | done |
| T2 | S1 | inline; Risk: item 2 | Guard de producción y cabeceras | done |
| T3 | S1 | inline; Risk: none (scripts + drill aislado) | Backup/restore | done |
| T4 | S1 | inline; Risk: none | critical-flows.test.mjs | done |
| T5 | S1 | inline; Risk: item 5 | Ambientes, workflow, docs, roadmap | done — `npm run verify` exit 0 |

## Log

### L1

Implementa ahora el punto del roadmap para:
Endurecimiento y lanzamiento

Plan aprobado: cerrar la fase 7 en local con guard, respaldos, flujo crítico hasta calidad y despliegue documentado; sin fase 6 ni proveedores externos.

### L2 — 2026-12-03

Implementación local completa: guard + cabeceras, backup/restore con drill, critical-flows, docs/despliegue, workflow, roadmap verificada en local (parcial HTTPS/cron). `npm run verify` observado en verde. Risk: item 2 (guard) e item 5 (workflow).

### L3 — code review

Review requested changes: rechazar secreto de plantilla de despliegue y hosts locales en `BETTER_AUTH_URL`. Recheck Approve.
