# T01 — Shared Zod contracts

Size L · Depends on: — · Workstream W4

## Goal

Every request and response that crosses the browser ↔ server boundary has a Zod schema in `packages/shared`, and the web app and the tests use the inferred types and runtime parsing instead of hand-written types and `as` casts. Behavior and JSON shapes do not change.

## Read first

- `packages/shared/src/index.ts`
- `apps/web/lib/tipos.ts`, `apps/web/app/components/tipos.ts`, `apps/web/lib/api-client.ts`, `apps/web/lib/api-server.ts`
- `apps/api/test/tipos.ts`
- `apps/api/src/validacoes/imovel.ts`, `apps/api/src/validacoes/usuario.ts`, `apps/api/src/services/complementosImovel.ts` (field lists, enums, limits)
- Each controller in `apps/api/src/controllers/` when you write its module's schemas (to copy the exact response shape)

## Steps

1. Add `zod` (latest 4.x) to `packages/shared` dependencies.
2. Create `packages/shared/src/contracts/` with one file per module: `envelope.ts`, `auth.ts`, `users.ts`, `properties.ts`, `photos.ts`, `documents.ts`, `contacts.ts`, `archive.ts`, `closing.ts`, `edit-requests.ts`, `deletion-requests.ts`, `features.ts`, `form-options.ts`, `geocoding.ts`, `olx.ts`, `public.ts`. Re-export everything from `packages/shared/src/index.ts`.
3. `envelope.ts`: `success(data)` → `z.object({ sucesso: z.literal(true), dados: data })`; `paginated(item)` → adds `total`, `page`, `total_paginas` exactly as the API sends them; `failure` → `z.object({ sucesso: z.literal(false), mensagem: z.string(), erros: z.array(z.string()).optional() })`. Export `Resposta<T>`-equivalent inferred types and remove the hand-written `Resposta`/`RespostaPaginada` types from `packages/shared/src/index.ts`.
4. Enums as `z.enum([...])` with the **current pt-BR values**: perfil (reuse `PERFIS`), property status, finalidade (all seven combinations), contact `tipo_pessoa`, contact `papeis`, `contato_imoveis.papel`, request status, archive `origem`, document `tipo`, details enums (`uso`, `etapa`, `orientacao_solar`, `chave_local`). Export the arrays and the inferred types. Replace the equivalent string arrays in the web app with these exports; the API validators keep their own arrays for now (they move to core in T06).
5. For each module write:
   - `<Thing>Input` schemas for request bodies and query strings, mirroring the API validators' accepted fields and limits (strings `.max(n)`, numbers `.int()`/`.nonnegative()`, enums). These are used for **types** now (`z.input<>`/`z.infer<>`); server-side runtime parsing starts in T07–T14.
   - `<Thing>` response schemas copying the exact JSON the controller sends (nullable columns `.nullable()`, numeric pg columns that arrive as strings: `z.string()`; check one real response with the integration tests if unsure).
6. Web app: replace types in `apps/web/lib/tipos.ts` and `apps/web/app/components/tipos.ts` with `z.infer` types from `@crm/shared` (delete the files when empty). Change `buscarApi` and `enviarApi` to take a response schema argument and return the parsed value (`schema.parse(json)`), removing `as` casts on JSON. Update every call site.
7. Tests: replace `apps/api/test/tipos.ts` and every `(await r.json()) as ...` in `apps/api/test/**` with schema parsing (`Schema.parse(await r.json())`). Delete `apps/api/test/tipos.ts`.
8. Add `packages/shared/test/contracts.test.ts` (Vitest; add a `vitest.config.ts` and `"test": "bun --bun vitest run"` to the package) with at least one valid and one invalid sample per input schema.
9. Lint config for `packages/shared`: add `eslint.config.mjs` (copy `e2e/eslint.config.mjs`, adjust globs) with `no-restricted-globals` for `Bun`, `process`, `window`, `document` and `no-restricted-imports` for `@crm/*` packages other than itself and for `node:*`; add `"lint": "eslint"` and `"check": "tsc --noEmit"` scripts and a `tsconfig.json` like `e2e/tsconfig.json` (no DOM, no node types).

## Constraints

- Do not change any API response or request shape. If a schema cannot describe a response without `z.any()`/`z.unknown()` fallbacks, describe it precisely; `z.unknown()` is only allowed for `dados_complementares` values (typed strictly in T18).
- Schemas live only in `packages/shared`; do not duplicate them in apps.

## Done when

- `bun run check`, `bun run test`, `bun run test:integration`, `bun run test:smoke`, `bun run test:e2e` pass.
- `grep -rnE "as (Resposta|Item|Foto|Registro)|json\(\)\) as" apps packages e2e --include=*.ts --include=*.tsx | grep -v node_modules` prints nothing.
- `packages/shared` lint is clean.

## Commits

1. `feat(shared): add Zod contracts for API requests and responses`
2. `refactor(web): parse API responses with shared contracts`
3. `test: parse API responses with shared contracts instead of casts`
