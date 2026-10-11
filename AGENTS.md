# CRM Garcia

Internal real-estate CRM (listings, contacts, closings, public showcase) for a single agency. User-facing text and domain code are in Brazilian Portuguese (pt-BR); keep that language for identifiers, messages, and UI. Tooling, contributor docs, and commits are in English.

**Not live yet.** There is no production deployment and no backwards-compatibility requirement. Schema, API contracts, routes, file layout, and dependencies may change freely when the work justifies it. Prefer the clean change over a shim, alias, or deprecation path.

## Layout

```text
apps/api            # Express 5 + pg, TypeScript ESM (Bun)
apps/web            # Next.js 16 (App Router); see apps/web/AGENTS.md
packages/database   # SQL migrations (schema.sql, NNN_*.sql)
docs/               # scope, backlog, delivery notes (pt-BR)
```

## Commands

Bun >= 1.3 (runtime and package manager, workspaces). Install once at the root with `bun install`.

| Command                                | Purpose                                    |
| -------------------------------------- | ------------------------------------------ |
| `bun run dev:api` / `bun run dev:web`  | Dev servers                                |
| `bun run lint`                         | ESLint (all workspaces)                    |
| `bunx prettier --check .`               | Formatting                                 |
| `bun run check`                        | Type-check (all workspaces)                |
| `bun run test`                             | Unit tests                                 |
| `bun run test:integration` | Panel + API over `/api/*` (`test/stack`) and in-process cases (builds first, needs PostgreSQL and Mailpit from `bun run db:up`) |
| `bun run test:smoke`       | Built panel + API over HTTP (builds first, needs PostgreSQL) |
| `bun run test:e2e`         | Playwright browser flows (builds first, needs PostgreSQL) |
| `bun run --filter @crm/api db:migrate`       | Apply pending migrations                   |

Before finishing a change, run lint, the format check, and the tests that cover it.

## Test-first (TDD)

Write the test before the code, every time: **red** (write a test for the behavior, run it, and see it fail for the right reason), **green** (the least code that passes), **refactor** (clean up with the suite green).

- A bug fix starts with a regression test that fails without the fix. Say which test failed in the commit body.
- A new or changed endpoint starts with a stack test: success, validation failure (400), the permission matrix (each role), not found, and a concurrency case where state is shared. Parse responses with the shared contract (`checked`); read the raw body to assert a field is absent.
- A user-visible flow starts with an e2e spec (role and accessible-name selectors, setup through the API). A new page is added to the accessibility spec.
- New tooling is a small pure function with unit tests first, then the wiring.
- The stack run (`test:stack`) fails if a route of the panel has no test. Never delete or weaken an assertion to get green. A change that touches `packages/core/src`, `apps/web/app/api` or `packages/shared/src/contracts` without a test change is blocked by CI.

## Conventions

- Commits: English Conventional Commits (`feat(api): ...`), one logical change each. Do not commit unless asked.
- Migrations: add `NNN_name.sql`; applied ones are checksum-verified. Before go-live they may be rewritten or squashed, but say so first, since local databases then need re-initializing.
- API layering: routes wire HTTP, controllers parse requests and shape responses, services hold business rules, SQL stays parameterized.
- API errors use `{ sucesso: false, mensagem }`. Handle errors at the boundary; do not catch just to log and rethrow.
- Check for an existing dependency or platform API before adding a package.
- Pure file moves or renames: `git mv`, not read/write/delete.
- Keep docs in sync with behavior; no speculative docs.

## Never

- Commit `.env*` (except `.env.example`), uploads, database dumps, or spreadsheets with client data.
- Run `db:init` on a non-empty database, or the Imobzi scripts in `apps/api/scripts/imobzi/`, unless asked. They change real data.
