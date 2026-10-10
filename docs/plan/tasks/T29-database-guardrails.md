# T29 — Database layer guardrails

Size M · Depends on: T17 · Workstream W6 (closes the database access epic)

## Goal

The Kysely decision ([decisions/database-access.md](../decisions/database-access.md)) cannot silently erode. Typed access is enforced by tooling, and database behavior (constraints, locks, migrations) is tested directly.

## Read first

- `decisions/database-access.md`, `packages/core/src/db/*`, `packages/database/*`, T03 stack tests for the concurrency cases

## Steps

1. **Lint boundary.** ESLint `no-restricted-syntax`/`no-restricted-imports` in `packages/core` and `apps/web`: no `pool.query`, no `client.query`, no `import … from "pg"` outside `packages/database` (migration runner) and `packages/core/src/db/*`. `sql.raw` is banned everywhere. This is a rule, not a disable: no exceptions are added to pass it.
2. **Types freshness.** `bun run db:types` must produce no diff after migrating a clean database; add the root script `db:types:check` (runs it and `git diff --exit-code packages/database/src/generated`). T28 wires it into CI; wire it into `integration` now.
3. **Transaction helper.** One `withTransaction(fn)` in `packages/core/src/db` (retry on serialization failure `40001` and deadlock `40P01`, max 3 attempts, no retry on other errors). Replace ad-hoc `db.transaction()` uses. Unit-test the retry policy with a fake executor.
4. **Database-level tests** (`packages/core/test/db/*.test.ts`, run against a throwaway schema like the stack): every `CHECK`, `UNIQUE` and foreign key the domain relies on has a test that violates it and asserts the error code (23514, 23505, 23503); cascade rules (`ON DELETE`) are asserted for properties → photos, features, documents; the lock cases (two concurrent closings, two reviews, two contact creations with the same phone) are asserted at the database level with `Promise.all`, independent of HTTP.
5. **Query plans for hot paths.** `explain.test.ts` runs `EXPLAIN (FORMAT JSON)` over the property list, archive list and public showcase queries on the seeded baseline (T04) and fails if a plan uses a sequential scan on a table above 1 000 rows without a filter that an index covers. Missing indexes found are added through a new migration.
6. Document the layer in `README.md` ("Banco de dados": how to add a migration, regenerate types, write a query, what is forbidden).

## Done when

- `grep -rn "pool.query\|client.query\|sql.raw" packages apps --include=*.ts -l` lists only `packages/database` and `packages/core/src/db`.
- Lint fails when a `pool.query` is added in a feature module (prove it once, then revert).
- Full gate and `bun run db:types:check` pass.

## Commits

1. `refactor(core): add a transaction helper with serialization retry`
2. `test(core): cover constraints, cascades, locks and query plans`
3. `build: forbid raw queries outside the data access layer`
