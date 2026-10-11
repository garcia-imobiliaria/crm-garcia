# Execution plan

Plan for the next development cycle, written for an executing agent (a fast, low-cost model) that runs one task at a time. Every decision that needs judgment was made here; tasks describe _what_ to change, _where_, and _how to prove it works_. If a task forces a decision that is not covered, stop and ask (see [Stop conditions](#stop-conditions)).

## How to execute a task

1. Read this file, then **only** the task file you are executing and the files it lists under _Read first_.
2. Check the task's _Depends on_ list in [STATUS.md](STATUS.md). Never start a task whose dependencies are not `done`.
3. Set up the environment ([Environment](#environment)) if it is not running.
4. Follow the steps in order. Do not widen the scope.
5. Run every command under _Done when_ and confirm each expected result.
6. Commit as the task says (English Conventional Commits; one logical change per commit). Push only if the user asked for it in your session.
7. Update [STATUS.md](STATUS.md): mark the task `done`, add the commit hashes and any note a later task needs. Commit that change with the task's last commit.

## Global rules

These apply to every task and override anything a task file seems to allow.

- **Never silence a check.** No `eslint-disable`, `@ts-ignore`/`@ts-expect-error`, `as any`, `as unknown as`, `any` in types, non-null `!` to dodge `undefined`, rule set to `"off"`/`"warn"`, or relaxed `tsconfig` option to make something pass. Fix the code: type guards, Zod parsing, explicit `if` checks, `item()`/`presente()` helpers in tests. The only accepted exceptions are already in the repo and listed in T19; do not add new ones. `as const` and `satisfies` are fine.
- **New and rewritten files are clean.** Any file you create or substantially rewrite must have zero lint errors and zero warnings in its workspace, including JSDoc.
- **JSDoc** follows `eslint.jsdoc.mjs`: exported functions, types and interfaces have a real description; functions document `@param` and `@returns` (descriptions, not types). Never write empty `/** */` blocks or bare `@param name` tags.
- **Language.** Until T20 starts, keep existing identifiers as they are (pt-BR). New _infrastructure_ you create (packages, helpers, config, test utilities) is named in English. From T20 on, everything is English per [glossary.md](glossary.md). User-facing text stays pt-BR (moves into i18n catalogs in T23–T24).
- **Contracts stay stable inside a phase.** In phases 0–2, URL paths and JSON field names do not change; tests prove behavior is preserved. They change only in T20–T22.
- **SQL** stays parameterized. Dynamic identifiers (column names) come only from code allowlists, never from input.
- **Edit tests by reading them, never by script.** Do not rewrite test files with regexes or heuristics that guess ("wrap every call whose next lines mention a 4xx"). A script that guesses produces plausible but wrong edits, and the suite then passes or fails for the wrong reasons. Convert one test at a time, run it, then move on. Scripts are fine for pure renames the compiler verifies.
- **A parsed response must not hide what a test is checking.** `schema.parse` strips unknown keys, so a test that asserts a field is _absent_ (privacy, hidden prices, no `senha_hash`) must read the raw body, not the parsed object. A test that expects an error status asserts the status first and does not parse the body with a success contract.
- **Do not weaken an assertion to make it compile.** Changing `assert.equal(x[campo], undefined)` into a substring search, or `assert.equal(a, b)` into `assert.ok(a)`, is a regression in coverage. If a type blocks the original assertion, fix the type or the contract.
- **Test first (TDD).** Red, green, refactor: write the test, watch it fail for the right reason, then make it pass; a bug fix starts with a regression test that fails without the fix. The full protocol (what each kind of change must add) is in `AGENTS.md` under _Test-first_ and in [tasks/T31](tasks/T31-regression-stages.md). Commit bodies of fixes name the test that failed first.
- **Moves are `git mv`.** Pure moves and renames use `git mv` so history follows the file.
- **Dependencies.** Add only the packages a task names, at the versions it names (or the latest compatible if it says so). Run `bun install` at the root.
- **Never** commit `.env*` (except `.env.example`), uploads, dumps or spreadsheets; never run `db:init` on a non-empty database; never run the Imobzi scripts.

## Stop conditions

Stop, write the reason in STATUS.md under the task, and report to the user when:

- a step's instructions do not match the code (a file, function or route the task names does not exist or behaves differently);
- a test fails and two focused attempts did not fix it;
- the fix needs a decision not covered here (new dependency, schema change, behavior change, security trade-off);
- you would need to break a [global rule](#global-rules).

## Environment

```bash
bun install
bun run db:up                     # PostgreSQL 16 (and Mailpit from T03) via docker compose
cp apps/api/.env.example apps/api/.env   # first time only; then set the values below
```

Local test values for the server env file (`apps/api/.env` until T15, `apps/web/.env` after T15; both gitignored):

```dotenv
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=crm_imobiliario
DB_SSL=false
JWT_SECRET=local-test-secret-with-more-than-thirty-two-bytes
WEB_APP_URL=http://localhost:3001
CORS_ORIGINS=http://localhost:3001
```

The full gate before any commit that touches code:

```bash
bun run format:check && bun run check && bun run lint && bun run test
```

Plus, when the task says so: `bun run test:integration`, `bun run test:smoke`, `bun run test:e2e`. The web lint currently has a known backlog (fixed in T26–T27); "lint passes" means: no _new_ errors or warnings, and the files you touched are clean. Compare with `bun run lint 2>&1 | grep problems` before and after.

## Target architecture

```text
apps/web            Next.js 16 full stack: pages, Route Handlers (app/api/**), proxy.ts
packages/core       Domain use cases, rules, data access (Kysely), auth, email, files. Server-only.
packages/database   Migrations, migrate/seed CLIs, generated Kysely types
packages/shared     Zod contracts (requests, responses, enums) used by browser and server. No Node/Bun APIs.
packages/testing    Faker builders, fixture files, test stack bootstrap and HTTP client
e2e                 Playwright specs
tools/imobzi        Imobzi exploration/import scripts (manual, never automated)
```

- One server: Next.js running on Bun (`bun --bun next`). The Express app and the `/api/[...path]` proxy disappear.
- Server components call `@crm/core` directly. Browser code calls Route Handlers under `/api/**`, which parse input with `@crm/shared` Zod schemas, call core, and return typed JSON.
- The monorepo stays: future lambdas or auxiliary services become new `apps/*` or `packages/*`.
- Language: English code, database and URLs; UI in `next-intl`, locale resolved from the user cookie, then `Accept-Language`, defaulting to pt-BR.

## Decision matrix

Tasks are grouped into workstreams. Each workstream is scored 1–5 on five criteria; the weighted score orders workstreams that have no hard dependency between them.

| Criterion            | Weight | Meaning of a high score                                                  |
| -------------------- | -----: | ------------------------------------------------------------------------ |
| Unblocks (U)         |      3 | Later workstreams depend on it or become cheaper and safer because of it |
| Safe to do early (E) |      3 | Its output survives later work; doing it now causes no rework            |
| Risk reduction (R)   |      2 | It catches regressions or removes uncertainty for later changes          |
| Direct value (V)     |      1 | Visible benefit to users or day-to-day development on its own            |
| Cheapness (C)        |      1 | Small effort (5 = a few hours of mechanical work)                        |

| Workstream                         | Tasks        |   U |   E |   R |   V |   C | Score |
| ---------------------------------- | ------------ | --: | --: | --: | --: | --: | ----: |
| W1 Test data builders and seeding  | T02 T04      |   4 |   5 |   4 |   3 |   4 |    42 |
| W2 Stack-level integration tests   | T03          |   4 |   4 |   5 |   2 |   3 |    39 |
| W3 E2E coverage                    | T05 T32      |   3 |   4 |   5 |   3 |   3 |    37 |
| W4 Shared Zod contracts            | T01          |   5 |   3 |   3 |   2 |   3 |    35 |
| W5 Single Next.js server           | T06–T15      |   5 |   3 |   2 |   5 |   1 |    34 |
| W6 Typed SQL (Kysely)              | T16–T17, T29 |   4 |   2 |   3 |   3 |   2 |    29 |
| W7 Strict types, no escape hatches | T18–T19      |   2 |   2 |   3 |   4 |   3 |    25 |
| W13 Regression safety nets         | T31          |   4 |   4 |   5 |   2 |   3 |    38 |
| W11 Quality gates in CI            | T28          |   1 |   3 |   3 |   2 |   5 |    25 |
| W8 English database and code       | T20–T22      |   3 |   2 |   1 |   4 |   1 |    22 |
| W9 Internationalization            | T23–T24      |   2 |   2 |   1 |   4 |   2 |    20 |
| W10 Lint zero and JSDoc complete   | T26–T27      |   1 |   1 |   2 |   3 |   2 |    15 |
| W12 English documentation          | T25          |   1 |   1 |   1 |   3 |   3 |    14 |

Hard dependencies (they override the score):

- **Contracts first.** W4 → W1, W2. Builders produce typed request payloads and tests parse responses with real schemas; without the contracts both would need casts, which the global rules forbid. Contracts are written against the current Express responses, so they are also safe to do first.
- **Tests before the refactor.** W1 → W2, W3 → W5. The same HTTP and browser tests must pass before and after the server merge; that is the proof nothing regressed.
- **Contracts before the merge.** W4 → W5. Route Handlers are written once, already parsing with Zod.
- **Safety nets before risky change.** T31 (regression stages) goes right after T05, so the server merge runs through staged CI and the test-change guard. The schema is free to change until go-live, so no task protects existing rows.
- **Database access is an epic.** The choice of Kysely over Drizzle, Prisma and the classic ORMs is recorded in [decisions/database-access.md](decisions/database-access.md); T16–T17 adopt it and T29 enforces it.
- **Merge before typing and renaming.** W5 → W6 → W8. Renaming or typing the Express layer would be thrown away. Typed SQL comes _before_ the English rename so the rename is compiler-driven: rename the schema, regenerate types, fix every error `tsc` reports.
- **Strict types before the rename.** W7 → W8, for the same reason: the stricter the compiler, the fewer silent misses during the rename.
- **Rename before i18n.** W8 → W9. Message keys and component names are created once, in English.
- **Documentation last.** W9 → W10 → W12: JSDoc and docs describe the final code. W11 closes the cycle by enforcing zero warnings and coverage thresholds in CI.

Resulting order: W4 (T01) → W1 (T02) → W2 (T03) → W1 (T04) → W3 (T05, T32) → W13 (T31) → W5 (T06–T15) → W6 (T16–T17, T29) → W7 (T18–T19) → W8 (T20–T22) → W9 (T23–T24) → W12 (T25) → W10 (T26–T27) → W11 (T28). W12 moves before W10 because T27 documents code in English and T25 is independent of code; both are cheap and T26–T27 should be the last code-wide sweep before gates.

## Tasks

| ID  | Task                                                                    | Size | Depends on |
| --- | ----------------------------------------------------------------------- | ---- | ---------- |
| T01 | [Shared Zod contracts](tasks/T01-shared-contracts.md)                   | L    | —          |
| T02 | [Test data builders with Faker](tasks/T02-test-data-builders.md)        | M    | T01        |
| T03 | [Stack-level integration tests](tasks/T03-stack-integration-tests.md)   | L    | T02        |
| T04 | [Realistic seed for tests and development](tasks/T04-realistic-seed.md) | M    | T03        |
| T05 | [E2E coverage per domain](tasks/T05-e2e-coverage.md)                    | L    | T04        |
| T32 | [Text contrast palette](tasks/T32-contrast-palette.md)                  | M    | T05        |
| T31 | [Regression stages and change protocol](tasks/T31-regression-stages.md) | M    | T32        |
| T06 | [Core and database packages](tasks/T06-core-package.md)                 | M    | T31        |
| T07 | [Auth and session in Next.js](tasks/T07-next-auth.md)                   | L    | T06        |
| T08 | [Slice: features and form options (pilot)](tasks/T08-slice-features.md) | S    | T07        |
| T09 | [Slice: properties](tasks/T09-slice-properties.md)                      | L    | T08        |
| T10 | [Slice: photos, files and documents](tasks/T10-slice-files.md)          | L    | T09        |
| T11 | [Slice: contacts](tasks/T11-slice-contacts.md)                          | M    | T09        |
| T12 | [Slice: archive, closing and reopening](tasks/T12-slice-archive.md)     | M    | T11        |
| T13 | [Slice: edit and deletion requests](tasks/T13-slice-requests.md)        | M    | T09        |
| T14 | [Slice: public site, OLX feed and geocoding](tasks/T14-slice-public.md) | M    | T10        |
| T15 | [Remove Express](tasks/T15-remove-express.md)                           | M    | T08–T14    |
| T16 | [Kysely setup and first modules](tasks/T16-kysely-setup.md)             | L    | T15        |
| T17 | [Kysely for the remaining modules](tasks/T17-kysely-rest.md)            | L    | T16        |
| T29 | [Database layer guardrails](tasks/T29-database-guardrails.md)           | M    | T17        |
| T18 | [Strict JSON columns and domain gaps](tasks/T18-strict-json.md)         | M    | T29        |
| T19 | [Strict compiler and no escape hatches](tasks/T19-strictness.md)        | M    | T18        |
| T20 | [English database](tasks/T20-english-database.md)                       | M    | T19        |
| T21 | [English code in packages and tests](tasks/T21-english-packages.md)     | L    | T20        |
| T22 | [English code and URLs in the web app](tasks/T22-english-web.md)        | L    | T21        |
| T23 | [i18n setup with next-intl](tasks/T23-i18n-setup.md)                    | M    | T22        |
| T24 | [i18n extraction of all UI text](tasks/T24-i18n-extraction.md)          | L    | T23        |
| T25 | [Documentation in English](tasks/T25-english-docs.md)                   | M    | T24        |
| T26 | [Lint at zero](tasks/T26-lint-zero.md)                                  | M    | T25        |
| T27 | [JSDoc complete](tasks/T27-jsdoc-complete.md)                           | M    | T26        |
| T28 | [Quality gates in CI](tasks/T28-quality-gates.md)                       | S    | T27        |

Shared references: [glossary.md](glossary.md) (pt-BR → English names, used from T20) and [recipes/route-slice.md](recipes/route-slice.md) (the pattern every slice T08–T14 follows).

## Known external follow-ups (not tasks for the executor)

- `git push` from the development machine fails with `Permission denied (publickey)`; the user pushes manually.
- The OLX feed moves to the web host in T14 (same path) and to `/feeds/olx.xml` in T22; the portal's configured feed URL must follow. Tell the user at the end of each of those tasks.
- T18 and T20 change the schema without converting data (the project is not live; [decisions/pre-go-live-schema.md](decisions/pre-go-live-schema.md)). Local databases are reset with `bun run db:reset` and refilled with `bun run db:seed`; tell the user at the end of both tasks. Real Imobzi data in a local database is re-imported by the user afterwards.
- Before the first real deployment, do the go-live checkpoint in that decision record (freeze migrations, add upgrade-with-data tests).
