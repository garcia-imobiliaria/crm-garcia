# T20 — English database

Size L · Depends on: T19, T30 · Workstream W8

## Goal

Database objects, enumerated values and JSON keys are in English per [glossary.md](../glossary.md), migrated in place so existing data survives. Because Kysely types are generated and the contracts are typed, the compiler lists every place to update.

## Steps

1. Update `AGENTS.md`: identifiers, database and URLs are English (glossary in `docs/plan/glossary.md`); user-facing text is pt-BR through i18n. Commit separately.
2. Migration runner (`packages/database/src/migrate.ts`): before reading `schema_migrations`, if column `arquivo` exists, rename `arquivo`→`file_name` and `aplicado_em`→`applied_at` (idempotent). Use the new names everywhere in the runner.
3. Migration `packages/database/migrations/015_english_schema.sql`, in this order inside the runner's transaction:
   1. Disable the archive immutability trigger for the duration of the migration.
   2. Drop CHECK constraints that list enumerated values; `UPDATE` every enumerated column to the English values; recreate the CHECK constraints with English values and English names (`<table>_<column>_check`).
   3. Rename JSON keys: `dados_complementares` keys (including `owners[]` inner keys), and the property-column keys inside `arquivo_eventos.dados`, `solicitacoes_edicao.alteracoes` and `.base`. Write a temporary SQL function `rename_jsonb_keys(doc jsonb, map jsonb) returns jsonb` at the start and drop it at the end.
   4. Feature codes: update `caracteristicas.codigo` and `imovel_caracteristicas.caracteristica_codigo` with the glossary map (drop and recreate the foreign key around the update if it is not `ON UPDATE CASCADE`); map `grupo` and `categoria` values.
   5. Rename columns, then tables, then indexes and constraints whose names contain old table names.
   6. Recreate the trigger functions with English names and bodies that use the new table/column names (get current bodies with `pg_get_functiondef`), recreate the triggers with English names, drop the old functions.
   7. Re-enable the archive trigger.
4. Verify on three databases: fresh `db:init`; a seeded dev database (`bun run db:seed`); a copy of a seeded database with archive events and pending requests. Compare row counts per table before/after and spot-check JSON keys. Write the check commands in the commit body.
5. `bun run db:types`; fix every compile error in `packages/core`, `packages/database`, `tools`. Update `@crm/shared` contracts: response and request field names and enum values follow the glossary (envelope keys stay until T22). Fix the resulting errors in `apps/web`, `packages/testing`, tests and e2e (field names and enum values only; identifiers and file names are T21–T22).
6. Labels: UI maps from enum code to pt-BR label (roles, statuses, purposes, …) are now keyed by English codes; keep the pt-BR label text.

## Constraints

- No data loss: the migration must be reversible by reading it, and verified as in step 4. Tell the user to back up any real database before `bun run db:migrate`.
- Page URLs, API paths and the envelope keys do not change in this task.

## Done when

- `psql … -c "\dt"` shows only English table names; `grep -rnE "imoveis|contatos|usuarios|solicitacoes|caracteristicas|arquivo_eventos" packages apps tools --include=*.ts --include=*.tsx | grep -v node_modules | grep -v migrations/0` prints nothing (URL path segments excepted until T22).
- Full gate passes.

## Commits

1. `docs: adopt English identifiers and the glossary`
2. `feat(database)!: rename schema, values and JSON keys to English`
3. `refactor!: use English field names in contracts and code`
