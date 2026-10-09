# Status

Update this file at the end of every task (see [README.md](README.md#how-to-execute-a-task)). Notes are for the next executor: anything a later task needs to know that is not obvious from the code.

| ID  | Status | Commits | Notes |
| --- | ------ | ------- | ----- |
| T01 | in progress (step 7 pending) | a4092e5 and the commits that follow it on dev | **Done:** steps 1–5, 8 and 9; step 6 (web app): every panel call site parses its response with a shared contract (`buscarApi`, `buscarApiPublica`, `enviarApi`, `chamarApi`); `lib/tipos.ts` and `components/tipos.ts` are inferred from the contracts; the legacy `Resposta`/`RespostaPaginada` types are removed; no `as` on API JSON remains in the web app. Gates green: shared check, lint and tests (10), web check and unit tests (5), smoke, e2e (8), API integration (42). **Pending (step 7):** `apps/api/test/tipos.ts` (local `Item`/`Resposta` bags) and the 235 `request(...)` calls in `apps/api/test/integration/crm.test.ts` (155 `.dados` reads), plus `smoke/painel.test.ts`: give `request` a response-schema argument and parse with the contracts. The `as unknown as Request/Response` casts in `geocodificacao.test.ts` and `validacoes.test.ts` become typed fakes. **Lint:** web lint went from 155 errors / 89 warnings to 210 errors / 11 warnings. The new findings come from stricter types (`prefer-nullish-coalescing`, `no-unnecessary-condition`, `consistent-type-definitions`, `require-jsdoc` on new exports) and belong to T26/T27. |
| T02 | todo (after T01 step 7) |         |       |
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

## Lessons from the web migration

- Keep a pre-existing `"use client"` directive as the first statement. A late or parenthesized directive silently becomes an expression.
- Schemas describe what the server sends, not what the component would like: list items are partial by role; closings only accept sale or rental; the archive list spreads the property snapshot and the event row into one item; a contact write returns `RETURNING *`, which has no `papeis`.
- Numeric columns stay strings in the UI: `DadosForm` latitude and longitude are text, and comparisons must parse them.
- Do not rewrite imports with a regex over whole directories: removing every import line that mentions a name also removes unrelated names. Restore from the compiler's "Cannot find name" list instead.
- Lenient reads, strict writes: stored complementary data uses `propertyDetailsRead` (tolerates legacy keys); writes use the strict `propertyDetailsSchema`. T18 removes the lenient read once legacy keys are migrated.
