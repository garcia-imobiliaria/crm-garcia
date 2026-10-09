# T08 — Slice: features and form options (pilot)

Size S · Depends on: T07 · Workstream W5

## Goal

First slice through [recipes/route-slice.md](../recipes/route-slice.md), on two small read-only routes. It validates the recipe end to end; fix the recipe file if a step turns out wrong and note it in STATUS.

## Routes

| Method | Path                 | Express handler                                  | Access                  |
| ------ | -------------------- | ------------------------------------------------ | ----------------------- |
| GET    | /api/caracteristicas | `caracteristicaController.listarCaracteristicas` | logged-in user          |
| GET    | /api/opcoes-cadastro | `cadastroAvancadoController.opcoes`              | as in `imovelRoutes.ts` |

Core files: `packages/core/src/features/list-features.ts`, `packages/core/src/form-options/get-form-options.ts`.

## Steps

Apply the recipe. Server components that fetch these (search `buscarApi` for `caracteristicas` and `opcoes-cadastro`) call the use cases directly.

## Done when

Full gate passes. Express no longer registers these routes; the proxy allowlist no longer lists them.

## Commit

`refactor: serve features and form options from Next.js`
