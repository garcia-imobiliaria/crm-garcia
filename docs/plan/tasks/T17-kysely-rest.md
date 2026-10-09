# T17 — Kysely for the remaining modules

Size L · Depends on: T16 · Workstream W6

## Goal

No untyped SQL remains in core, tools or tests helpers.

## Steps

1. Apply T16 step 3 rules to: photos, documents, contacts (including `services/acessoContatos.ts`), archive (`services/arquivoSnapshot.ts`), closing, edit requests, deletion requests, showcase (`services/regiaoPublica.ts` stays pure), OLX (`services/grupoOlx.ts` data loading), geocoding, `packages/database/src/migrate.ts` (it may keep raw `sql` for DDL file execution, typed results only), `packages/core/scripts/create-admin.ts`, `tools/**`.
2. Delete `transacao`, `unico` and `Executor` once unused; delete `pool` exports used only by them (the Kysely instance owns the pool).
3. Re-enable in `packages/core/eslint.config.mjs` (and tools) every `@typescript-eslint/no-unsafe-*` rule that was copied as `"off"` from the old api config. Fix all findings with proper types (generated DB types, `@crm/shared` schemas, Zod parsing of JSON).

## Done when

- `grep -rnE "\.query(<|\()" packages/core/src packages/database/src tools --include=*.ts` prints only `migrate.ts` DDL execution (if any).
- No `no-unsafe-*` rule is `"off"` in core, database or tools lint configs.
- Full gate passes.

## Commits

1. `refactor(core): type the remaining queries with Kysely`
2. `chore(lint): enforce no-unsafe rules in core and tools`
