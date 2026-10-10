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
