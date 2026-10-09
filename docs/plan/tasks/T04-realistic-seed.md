# T04 — Realistic seed for tests and development

Size M · Depends on: T03 · Workstream W1

## Goal

Tests and manual QA run on a realistic baseline (dozens of properties across types, statuses and purposes, photos, owners, contacts, archive events, pending requests), created through the application itself so the seed keeps working through the refactor. There is currently no seed beyond five accounts.

## Read first

- `packages/testing/src/stack-client.ts`, `packages/testing/src/builders/*` (T02, T03)
- `apps/api/test/support/global-stack.ts`, `apps/api/test/support/servidor-e2e.ts`, `e2e/playwright.config.ts`

## Steps

1. `packages/testing/src/seed.ts`: `seedBaseline(client: StackClient, options?)` logs in as admin/manager/agent accounts and creates, in this order, via the panel API:
   - 80 contacts (`buildContact`), mixed individual/company and roles;
   - 40 properties (`buildProperty`) spread over every status, every purpose combination and every base type; 70 % with 1–4 photos (`png()` in different colors), 50 % with features, 60 % with 1–2 owners from the contacts (shares summing to 100);
   - 6 properties published on the site, 4 marked for portals;
   - 5 archive events, 1 closing (sale), 3 pending edit requests created by an agent on properties owned by another user, 2 pending deletion requests.
     Returns a typed `SeedManifest` (ids and counts per category) for assertions.
2. Use `seedBaseline` in `global-stack.ts` after the stack starts and `provide("seed", manifest)`. Add one stack test file `seeded-listing.test.ts` that checks list filters and pagination against the manifest (counts by status, purpose, type; page sizes; ordering stability).
3. `servidor-e2e.ts` seeds when `E2E_SEED=1`; set it in `e2e/playwright.config.ts` `webServer.env` and in `test:ambiente`, so manual QA starts with realistic data. Print the manifest summary.
4. Development seed CLI: `packages/testing/src/cli/seed-dev.ts`, root script `db:seed` → `bun packages/testing/src/cli/seed-dev.ts`. It reads `SEED_BASE_URL` (default `http://localhost:3001`), `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`; **refuses to run** when the target already has any property (`GET /api/imoveis` total > 0) unless `--allow-non-empty` is passed, and always prints the target URL first. Document it in the README "Ambiente local" section.

## Constraints

- No direct SQL inserts in the seed (only the accounts that `ambiente.ts` already creates).
- Deterministic with `TEST_SEED`.

## Done when

- `bun run test:integration`, `bun run test:smoke`, `bun run test:e2e` pass with the seed active; seeding finishes in under 60 s locally.
- `bun run db:seed` against a fresh dev database fills it; against a non-empty one it refuses.

## Commits

1. `test: seed a realistic baseline through the panel API`
2. `feat: add a development seed command`
