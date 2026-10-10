# T20 — English database

Size M · Depends on: T19 · Workstream W8

## Goal

Database objects, enumerated values and JSON keys are in English per [glossary.md](../glossary.md), in a single new English baseline schema (the project is not live, see [decisions/pre-go-live-schema.md](../decisions/pre-go-live-schema.md): no data is converted). Because Kysely types are generated and the contracts are typed, the compiler lists every place to update.

## Steps

1. Update `AGENTS.md`: identifiers, database and URLs are English (glossary in `docs/plan/glossary.md`); user-facing text is pt-BR through i18n. Commit separately.
2. **Generate the baseline on a scratch database, once.** Create a scratch schema, apply the current migrations, then apply a throwaway rename script (not committed) that follows the glossary: enumerated values and their CHECK constraints, column, table, index, constraint, trigger and function names, `schema_migrations` (`file_name`, `applied_at`). Dump the result (`pg_dump --schema-only --no-owner --no-privileges`, plus `--data-only` for the feature catalog table) and clean it into `packages/database/migrations/001_baseline.sql`. JSON keys (`dados_complementares`, edit-request and archive snapshots) are not stored data any more: they are defined by the shared schemas and CHECKs in the baseline, in English.
3. **Replace the chain.** Remove the old `schema.sql` and `NNN_*.sql` with `git rm`; the runner (`packages/database/src/migrate.ts`) uses only the new `schema_migrations` names, with no compatibility branch. Keep checksum verification and idempotence, and cover them with a unit test (applying twice changes nothing; editing an applied file is refused).
4. **Reset tooling.** `bun run db:reset` (`packages/database/src/reset.ts`): prints the target, refuses unless the host is `localhost`/`127.0.0.1` and `--yes` is passed, drops and recreates the schema, then applies the baseline. Document it in the README next to `db:seed`. Never run it against an unknown database.
5. Verify on a fresh `db:reset`: `bun run db:seed`, then the full gate.
6. `bun run db:types`; fix every compile error in `packages/core`, `packages/database`, `tools`. Update `@crm/shared` contracts: response and request field names and enum values follow the glossary (envelope keys stay until T22). Fix the resulting errors in `apps/web`, `packages/testing`, tests and e2e (field names and enum values only; identifiers and file names are T21–T22).
7. Labels: UI maps from enum code to pt-BR label (roles, statuses, purposes, …) are now keyed by English codes; keep the pt-BR label text.

## Constraints

- No data conversion and no compatibility code: existing local databases are reset, not migrated. Say so in the final message.
- Page URLs, API paths and the envelope keys do not change in this task.

## Done when

- `psql … -c "\dt"` shows only English table names; `grep -rnE "imoveis|contatos|usuarios|solicitacoes|caracteristicas|arquivo_eventos" packages apps tools --include=*.ts --include=*.tsx | grep -v node_modules | grep -v migrations/0` prints nothing (URL path segments excepted until T22).
- Full gate passes.

## Commits

1. `docs: adopt English identifiers and the glossary`
2. `feat(database)!: replace the migrations with an English baseline and add db:reset`
3. `refactor!: use English field names in contracts and code`
