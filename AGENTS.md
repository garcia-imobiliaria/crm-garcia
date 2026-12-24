# CRM Garcia

Internal real-estate CRM (listings, contacts, closings, public showcase) for a single agency. User-facing text and domain code are in Brazilian Portuguese (pt-BR); keep that language for identifiers, messages, and UI. Tooling, contributor docs, and commits are in English.

**Live since 2026-12-17.** Production holds the agency's real data (M1-07, `deploy/PRODUCAO.md` 2.7). Migrations never lose data: they are append-only, convert existing rows when the schema changes, and are never squashed; never re-create a database to apply a change. Before merging a migration that touches real data (renames, type changes, back-fills, deletions), run it on a production backup restored to a local stack (`deploy/PRODUCAO.md` 8.5 and 9). The panel and the API deploy together, so API contracts, routes, file layout and dependencies may still change without shims or deprecation paths.

## Layout

```text
apps/api            # Express 5 + pg, TypeScript ESM (Bun); see apps/api/AGENTS.md
apps/web            # Next.js 16 (App Router); see apps/web/AGENTS.md
packages/shared     # zod contracts shared by the API, the panel and the tests
packages/testing    # builders, seed and stack client for tests
packages/database   # Drizzle schema, generated migrations, db:migrate
packages/domain     # business rules by module (contratos, imoveis, contatos, ...); no HTTP or UI
e2e                 # Playwright specs
tools/ci            # CI guards and workflow tests
deploy              # Dockerfiles and runbook
docs/               # scope, roadmap (docs/plan), QA (docs/qa); pt-BR except docs/plan and docs/qa/README.md
```

## Commands

Bun (version in `.bun-version`) is the runtime and package manager, with workspaces. Install once at the root with `bun install`.

| Command | Purpose |
| --- | --- |
| `bun run dev:api` / `bun run dev:web` | Dev servers (panel on http://localhost:3001) |
| `bun run db:up` / `bun run db:seed` | PostgreSQL and Mailpit in Docker / realistic local data |
| `bun run format:check` | Formatting (`bun fmt`, reads `prettier.config.mjs`) |
| `bun run lint` | ESLint (all workspaces) |
| `bun run check` | Type-check (`bun check`, all workspaces) |
| `bun run test` | Unit tests |
| `bun run test:integration` | Panel + API over `/api/*` (`test/stack`), in-process cases, and domain operations on a throwaway database (builds first, needs `db:up`) |
| `bun run test:smoke` | Built panel + API over HTTP (builds first, needs `db:up`) |
| `bun run test:e2e` | Playwright browser flows (builds first, needs `db:up`) |
| `bun run test:ambiente` | Built panel with seeded data on http://localhost:3201 for looking at the app ([docs/qa/README.md](docs/qa/README.md)) |
| `bun run bench` | Before/after numbers for a runtime or framework upgrade (needs `db:up`; [releases.md](docs/plan/decisions/releases.md)) |
| `bun run release:prepare minor` | Bump the version (below 1.0.0) and date the changelog and `NOVIDADES.md` ([releases.md](docs/plan/decisions/releases.md)) |
| `bun run db:migrate` | Apply pending migrations (an empty database gets the whole schema) |
| `bun run db:generate` | Generate the SQL migration for a schema change in `packages/database/src/schema` |

Before finishing a change, run lint, the format check, the type-check, and the tests that cover it. Report done with proof (the command and its result, or the diff), not a summary.

## Test-first (TDD)

Write the test before the code, every time: **red** (write a test for the behavior, run it, and see it fail for the right reason), **green** (the least code that passes), **refactor** (clean up with the suite green).

- A bug fix starts with a regression test that fails without the fix. Say which test failed in the commit body.
- A new or changed endpoint starts with a stack test: success, validation failure (400), the permission matrix (each role), not found, and a concurrency case where state is shared. Parse responses with the shared contract (`checked`); read the raw body to assert a field is absent.
- A user-visible flow starts with an e2e spec (role and accessible-name selectors, setup through the API). A new page is added to the accessibility spec.
- New tooling is a small pure function with unit tests first, then the wiring.
- No tautological tests: never compute the expected value with the code under test, and never assert only that a mock was called. Every test checks observable behavior (response, persisted row, rendered text).
- The stack run (`test:stack`) fails if a route of the panel has no test. Never delete or weaken an assertion to get green. A change that touches `apps/api/src`, `apps/web/app/api` or `packages/shared/src/contracts` without a test change is blocked by CI.

## Conventions

- Use the domain terms in `GLOSSARY.md`; do not invent synonyms. Add a row when a new concept appears.
- Choose the simplest code that meets the current requirement. Exception: the database schema and API contracts (`packages/shared/src/contracts`) are designed for the long term, even though they may still change. Fix the cause, not the symptom.
- Commits: English Conventional Commits (`feat(api): ...`), one logical change each. Do not commit unless asked.
- Changelog: add what people notice under `## [Unreleased]` in `CHANGELOG.md`, in the same PR, and a pt-BR line under `## [Unreleased]` in `NOVIDADES.md`, in its `### Painel` or `### Site` group, when users of the panel or site notice it. A release needs at least one Novidades line, even when nothing is visible (`releases.md`). Never write a version heading or bump `version` by hand, and never reach 1.0.0 (`docs/plan/decisions/releases.md`).
- Branches: work on a branch from `dev` and merge through a PR into `dev`; `main` only takes PRs from `dev` (`docs/plan/decisions/branches.md`). Never push to `main`.
- Migrations: change the Drizzle schema in `packages/database/src/schema`, run `bun run db:generate`, review and commit the generated SQL (CI fails without it). Never edit an applied migration. Functions, triggers and data go in a custom migration (`drizzle-kit generate --custom`). Never squash migrations or rewrite the baseline (see **Live since** above).
- API layering: routes wire HTTP, controllers parse requests and shape responses, services hold business rules, SQL stays parameterized.
- API errors use `{ sucesso: false, mensagem }`. Handle errors at the boundary; do not catch just to log and rethrow.
- Readable code, enforced in every workspace by the root `eslint.config.mjs`: names of at least three characters that say what the value is (`evento`, not `e`; `contato`, not `c`; `ctx`, `req`, `res`, `id`, `db` are fine), no index loops when an array method or `for...of` reads better, `async`/`await` with `try`/`catch` instead of `.then()`/`.catch()` chains, `catch (erro)` (or `falha` where `erro` is already a React state), named columns instead of `SELECT *`. `eslint-disable` comments are ignored and reported.
- Upgrading Bun, or Next.js, React or PostgreSQL by a major or minor version: the PR carries the `bun run bench` before/after table ([releases.md](docs/plan/decisions/releases.md), Runtime and framework upgrades).
- Check for an existing dependency or platform API before adding a package. Read a library's docs before deciding it cannot do something.
- Pure file moves or renames: `git mv`, not read/write/delete.
- Keep docs in sync with behavior; no speculative docs.
- Visuals: a PR that changes what people see (panel, site, public pages, generated documents) carries screenshots at 1280 and 390 px (before and after) and, for an interaction, a GIF of at most 15 s. Make them with `bun run midia` (scripted roteiros in `e2e/roteiros`, seeded data only, never production) and publish with `bun run midia:publicar -- --pr <n>`; paste the Markdown it prints in the PR. Media live on the orphan branch `midia`, never in the code tree ([docs/qa/README.md](docs/qa/README.md), [docs/fluxos/README.md](docs/fluxos/README.md)).
- Seeing the app: for a visual check or review, follow [docs/qa/README.md](docs/qa/README.md) (Playwright MCP over the seeded stack).

## Never

- Commit `.env*` (except `.env.example`), uploads, database dumps, spreadsheets with client data, or generated output (code graphs such as `graphify-out/`, screenshots, build output). The only home for screenshots and GIFs is the `midia` branch.
- Run the Imobzi scripts in `apps/api/scripts/imobzi/` or the local-copy scripts in `apps/api/scripts/copia-local/` on real data unless asked. They change real data. Cloud environments get real data only from a local copy anonymized and checked by `apps/api/scripts/copia-local` (no real CPF, CNPJ, phone, e-mail or full name left); raw data never goes to a cloud database. The one exception is the production server, loaded once with `preparar-producao.ts` (`deploy/PRODUCAO.md` 2.7).

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `garcia-imobiliaria/crm-garcia` (`gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one root `GLOSSARY.md`, with decisions in `docs/plan/decisions/`. See `docs/agents/domain.md`.
