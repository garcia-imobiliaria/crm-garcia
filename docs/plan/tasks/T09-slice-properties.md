# T09 — Slice: properties

Size L · Depends on: T08 · Workstream W5

## Goal

Property CRUD and listing run in Next.js through core use cases, following [recipes/route-slice.md](../recipes/route-slice.md).

## Routes

| Method | Path             | Express handler (`imovelController` unless noted) | Notes                                                                                                              |
| ------ | ---------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| GET    | /api/imoveis     | `listarImoveis`                                   | filters from `services/filtrosImoveis.ts`; keep the query parameter names and the 400 messages for invalid filters |
| POST   | /api/imoveis     | `criarImovel`                                     | `validarImovel` middleware becomes part of the use case input parsing; 201                                         |
| GET    | /api/imoveis/:id | `buscarImovel`                                    | full details (`services/fichaCompleta.ts`); 404 when not visible                                                   |
| PUT    | /api/imoveis/:id | `atualizarImovel`                                 | returns 202 with `pendente: true` when it creates an edit request instead of applying                              |
| DELETE | /api/imoveis/:id | `removerImovel`                                   | 204; roles as in `imovelRoutes.ts`                                                                                 |

Core files under `packages/core/src/properties/`: `list-properties.ts`, `create-property.ts`, `get-property.ts`, `update-property.ts`, `delete-property.ts`. Existing services (`acessoImoveis`, `alterarImovel`, `filtrosImoveis`, `fichaCompleta`, `complementosImovel`, `caracteristicas`, `contatosVinculados`, `qualidadeImovel`) are called from these; do not rewrite them here.

Pages that read properties through `buscarApi` (`app/page.tsx`, `app/imovel/[id]/page.tsx`, `app/imovel/[id]/editar/page.tsx`, `app/imovel/novo/page.tsx`, `app/components/CatalogoImoveis.tsx` if server-side) call the use cases directly.

## Steps

Apply the recipe. Port the property-related in-process tests from `apps/api/test/integration/internal.test.ts` (direct `criarImovel` call with a failing pool connection) to `packages/core/test/properties.test.ts` with `vi.spyOn(pool, "connect")`.

## Done when

Full gate passes; Express no longer registers `/imoveis` and `/imoveis/:id`.

## Commit

`refactor: serve properties from Next.js`
