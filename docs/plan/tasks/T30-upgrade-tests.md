# T30 — Migration and upgrade safety tests

Size M · Depends on: T06 · Must be done before T20 · Workstream W13

## Goal

Changing the schema (especially T20, which renames objects in place) is proven safe on a database that already holds data, not only on an empty one. The stack tests start from an empty schema; real databases do not.

## Read first

- `packages/database/*` (runner from T06), `packages/testing/src/seed.ts` (T04), `apps/api/test/support/ambiente.ts`

## Steps

1. `packages/testing/src/schema-at.ts`: `createSchemaAt(admin, migrationName)` creates a throwaway schema and applies migrations **up to and including** `migrationName`.
2. `packages/database/test/upgrade.test.ts`:
   - **Upgrade with data.** Create a schema at the migration before the newest one, insert representative rows with plain SQL fixtures (`packages/database/test/fixtures/<migration>.sql`: users, properties with photos/features, contacts, archive events, pending requests), run the remaining migrations, and assert row counts per table are unchanged, foreign keys intact, and key columns readable. Repeat for every migration step from `010` onward (loop over the migration list).
   - **Idempotence.** Running the migration command twice changes nothing and keeps checksums.
   - **Checksum guard.** Editing an applied migration file makes the runner refuse with a clear message.
   - **Empty install = upgraded install.** The schema produced by `init` on an empty database and the one produced by upgrading step by step have identical structure (compare `information_schema` columns, constraints and indexes).
3. Add a fixture file for each new migration as part of its own task; document this rule in `docs/plan/README.md` global rules (done in this task).
4. Run the upgrade tests in the CI `integration` job.

## Done when

- `bun run --filter @crm/database test` passes; deliberately breaking a migration (rename without data move) makes it fail (prove once, then revert).

## Commit

`test(database): prove migrations upgrade a populated database`
