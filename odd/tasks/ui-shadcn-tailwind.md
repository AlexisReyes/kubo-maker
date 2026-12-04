# UI shadcn + Tailwind redesign

Objective: Migrate apps/web to Tailwind v4 + shadcn/ui, move primary list creates into Dialogs, add Sonner toasts for create/edit actions, and smooth navigation transitions.
Branch: feature/ui-shadcn-tailwind
Delivery: ask-on-risk
Test runner: npm run lint / typecheck / build (no web unit tests)

## Specs

- S1: Integrate Shadcn + Tailwind to improve components and overall look and feel.
- S2: Integrate smooth effects and transitions in navigation.
- S3: For each list create/alta, add a button that opens a new window or modal for capture.
- S4: Integrate basic notifications whenever a create/edit action succeeds or fails.
- S5: Scope of modals: only primary list creates (customers, products, categories, materials, printers, users, quotes, production orders, cost settings, cost margins). Detail subforms stay inline with new styling.

## Tasks

- T1 [S1] setup — Tailwind v4 + shadcn init, brand tokens — route: inline — status: done — evidence: components.json, globals.css, ui/*
- T2 [S4] notify — Toaster + notifyResult on all mutations — route: inline — status: done — evidence: lib/notify.ts, layout Toaster
- T3 [S3] form-dialog — FormDialog + PageHeader — route: inline — status: done
- T4 [S3 S5] modals — migrate 10 primary creates — route: inline — status: done
- T5 [S1] restyle — tables, detail Cards, badges, auth/landing — route: inline — status: done
- T6 [S2] nav — Sheet mobile, icons, panel template transitions — route: inline — status: done
- T7 [S1-S4] cleanup-verify — remove legacy CSS; lint/typecheck/build; code-review — route: inline — status: done — commits: 5448319, follow-up FormDialog harden

## Log

- L1: User request (verbatim): "Ajusta el diseño UI. Integra Shadcn + tailwind para mejorar los componentes y el look and feel de la app en general. integra efectos y desplazamientos suaves en la navegacion. Para la captura/alta de cada elemento integra un boton que dirija a una ventana nueva/ o un modal donde se realice la captura. Integra notificaciones basicas cada que se realice o falle una accion de alta/edicion."
- L2: Scope choice: only primary list creates move to modal; detail subforms stay inline with new style.
- L3: Setup used style new-york + brand CSS variables; fixed CLI importing wrong `cn` package to `@/lib/utils`; Sonner without next-themes.
- L4: lint exit 0 after css.parser.tailwindDirectives; typecheck exit 0; next build exit 0.
