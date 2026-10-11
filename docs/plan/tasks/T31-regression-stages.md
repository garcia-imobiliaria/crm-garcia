# T31 — Regression stages and change protocol

Size M · Depends on: T32 · Workstream W13

## Goal

Every later task (and every feature added after this cycle) runs through stages that catch what unit tests miss: broken flows, API drift, accessibility regressions, flaky tests, vulnerable dependencies. Also writes down what "tested enough" means so a change cannot ship with only a happy-path check.

## Read first

- `.github/workflows/ci.yml`, `e2e/playwright.config.ts`, `e2e/specs/*`, `docs/plan/README.md`

## Steps

1. **Change protocol** (test first; lives in `AGENTS.md`, summarized in `docs/plan/README.md` global rules). Red, green, refactor. A change is done only when it adds or updates, written **before** the code:
   - a **contract** in `@crm/shared` when a request/response shape changes;
   - a **stack test** per new or changed endpoint: success, validation failure (400), permission matrix (each role), not-found, and, where state is shared, a concurrency case;
   - an **e2e spec** when a user-visible flow is added or its steps change (role/name selectors only), and the new page in the accessibility spec;
   - the **seed** (`seedBaseline`) when the feature needs data to be explorable;
   - for a bug, a **regression test that fails without the fix**;
   - **no deleted or weakened assertions** to get green (also checked by step 4).
   T31's own tooling follows it: each guard is a pure function with unit tests written first, then wired into CI.
2. **Staged CI.** Split `ci.yml` into stages with `needs:`: `verify` (format, lint, types, unit, build) → `integration` (stack + internal + smoke) → `e2e` (Playwright, Chromium) so failures point to the layer. Upload Playwright traces/videos on failure. Cache Bun and Playwright browsers.
3. **Cross-browser and viewport.** Playwright projects: Chromium desktop (required), plus Firefox and a mobile viewport (Pixel 7) running the `@smoke` tagged specs (login, list, property file, public site). Tag one spec per domain `@smoke`.
4. **Test-change guard.** A CI step on pull requests compares against the base: if files under `packages/core/src`, `apps/web/app/api` or `packages/shared/src/contracts` changed and no file under a `test`/`specs` folder changed, the job fails with a message pointing at the change protocol (escape hatch: PR label `no-tests-needed`, reviewed by a human). Another step fails when the count of `test(`/`it(` calls in the diff decreases without the label `test-removal-approved`.
5. **API drift check.** A stack test (`contracts-coverage.test.ts`) walks the route table of the panel (`apps/web/app/api` after T15, the proxy allowlist before) and fails if a route has no stack test hitting it (record hits through `StackClient`). Prevents new endpoints shipping untested.
6. **Accessibility gate.** The `expectAccessible` fixture (T05) runs on the main page of every domain; T32 removed the contrast exceptions; no baselines remain.
7. **Nightly job** (`schedule`, plus `workflow_dispatch`): full e2e with `--repeat-each=3` to surface flaky tests (any failure opens a summary in the job log), `bun audit` for vulnerable dependencies (fail on high/critical), and a dependency-update report (`bunx npm-check-updates` read-only, printed). Flaky tests are fixed or the root cause recorded, never retried silently: `retries` stays 0 in CI.
8. **Manual QA script.** `docs/qa/checklist.md` (pt-BR, for the agency): the 15 flows to click through on `bun run test:ambiente` before a release, each with the expected result and the role to use. Reviewed whenever a flow changes.

## Done when

- A pull request that touches `packages/core/src` without tests fails the guard (prove once); with a test it passes.
- Nightly workflow runs green via `workflow_dispatch`.
- `contracts-coverage.test.ts` fails when a new route is added without a stack test (prove once, revert).

## Commits

1. `docs: define the change protocol for tests`
2. `ci: split stages, add cross-browser smoke and test-change guards`
3. `ci: add a nightly flake, audit and dependency report`
4. `test: fail when a route has no stack test`
