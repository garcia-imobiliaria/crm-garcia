# Status

Update this file at the end of every task (see [README.md](README.md#how-to-execute-a-task)). Notes are for the next executor: anything a later task needs to know that is not obvious from the code.

| ID  | Status | Commits | Notes |
| --- | ------ | ------- | ----- |
| T01 | in progress | 1 commit (see git log `packages/shared`) | Contracts written and verified against controllers; shared lint at zero warnings; 10 contract tests; integration 42/42 still green. **Not done:** step 6 (web helpers `buscarApi`/`enviarApi` still type responses with `as`, and `lib/tipos.ts` / `app/components/tipos.ts` still hand-write types; the legacy `Resposta`/`RespostaPaginada` types in `packages/shared/src/index.ts` exist only so the web keeps compiling) and step 7 (`apps/api/test/tipos.ts` and `as` casts in `apps/api/test/**`). Next executor: start with the web helpers taking a schema, then migrate the 72 call sites (grep `buscarApi(` / `enviarApi(`), delete the legacy types, then the api tests. |
| T02 | todo (after T01)   |         |       |
| T03 | todo   |         |       |
| T04 | todo   |         |       |
| T05 | todo   |         |       |
| T06 | todo   |         |       |
| T07 | todo   |         |       |
| T08 | todo   |         |       |
| T09 | todo   |         |       |
| T10 | todo   |         |       |
| T11 | todo   |         |       |
| T12 | todo   |         |       |
| T13 | todo   |         |       |
| T14 | todo   |         |       |
| T15 | todo   |         |       |
| T16 | todo   |         |       |
| T17 | todo   |         |       |
| T18 | todo   |         |       |
| T19 | todo   |         |       |
| T20 | todo   |         |       |
| T21 | todo   |         |       |
| T22 | todo   |         |       |
| T23 | todo   |         |       |
| T24 | todo   |         |       |
| T25 | todo   |         |       |
| T26 | todo   |         |       |
| T27 | todo   |         |       |
| T28 | todo   |         |       |

Status values: `todo`, `in progress`, `done`, `blocked` (write the reason in Notes and stop).

## Baseline at plan time

- Branch `dev`. Unit 20 (api) + 5 (web), integration 42, smoke 1, e2e 8: all passing.
- Lint: api 0 errors / 299 warnings (jsdoc param/returns); web 155 errors / 89+ warnings (type-aware rules and jsdoc). e2e clean.
- Lint rules still disabled in `apps/api/eslint.config.mjs` and `apps/web/eslint.config.mjs`, `eslint-disable` comments and `as unknown as` casts in tests: inventoried in T19.

## Lessons recorded while executing T01 (read before the next task)

- **Verify every contract against the controller, not memory.** The first draft had wrong request fields: the review decision is `aprovar`/`negar` (not `recusar`), closing accepts only `venda`/`aluguel`, the form-options response uses `contatos`/`usuarios`/`imoveis` (not `responsaveis`), and the contact link accepts `remover`. Grep `req.body` and `res.json(` in the controller before writing a schema.
- **Zod import form:** use `import * as z from "zod"`. The named import `{ z }` is `undefined` under Vitest with Bun (CJS/ESM interop); the namespace import works everywhere.
- **Zod 4 API:** `z.email()` (not `z.string().email()`), `.loose()` (not `.passthrough()`), `z.iso.date()`, `z.uuid()`.
- **Numeric columns arrive as strings** (`pg` without a type parser). Contracts type them `string | null`; never `number` unless the value is an integer column.
- **Role-dependent fields:** property responses omit fields by profile (marketing never receives exact address fields; non-owners never receive private owner data). The contracts mark those fields optional on purpose; do not "fix" them into required.
- **Known inconsistencies to fix in T22, not now:** the vitrine response has no `sucesso` and uses `paginas`; `/caracteristicas` returns `tipos`; the detail and list use different pagination keys.
- **Lint for the shared package:** `jsdoc/lines-before-block` requires a blank line before each JSDoc block; `consistent-type-definitions` requires `interface` for object types; `require-param`/`require-returns` apply to exported functions.
