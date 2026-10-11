# T15 — Remove Express

Size M · Depends on: T08–T14 · Workstream W5

## Goal

One server. `apps/api` disappears; scripts, tests and the environment file move to their final homes.

## Steps

1. Confirm nothing is left: the proxy allowlist `rotas` in `apps/web/app/api/[...path]/route.ts` is empty and `apps/api/src/routes/*` register no routes. If not, stop: a slice is incomplete.
2. Delete `apps/web/app/api/[...path]/route.ts`, `apps/web/lib/api-server.ts` (move anything still used to `lib/server/`), and every `API_URL` read.
3. Scripts:
   - `apps/api/scripts/criar-admin.ts` → `packages/core/scripts/create-admin.ts` (`git mv`; content unchanged except imports); root script `usuario:inicial` → `bun --env-file=apps/web/.env packages/core/scripts/create-admin.ts`.
   - `apps/api/scripts/imobzi/` → `tools/imobzi/` as a workspace `@crm/imobzi` (add `tools/*` to root workspaces) with `tsconfig.json`, `eslint.config.mjs`, `check`/`lint` scripts. They import from `@crm/core`. Do not run them.
   - `apps/api/scripts/geocodificar-acervo.ts` → `tools/maintenance/geocode-catalog.ts` in the same way (workspace `@crm/maintenance`).
4. Tests:
   - `apps/api/test/support/ambiente.ts`, `global-stack.ts`, `servidor-e2e.ts` → `packages/testing/src/stack/` (`environment.ts`, `global-stack.ts`, `server.ts`). The environment now starts only `next start` (runs migrations via `@crm/database`, seeds accounts using core's password options). Export them from `@crm/testing/stack` (a separate entry so Playwright never loads Bun code).
   - Stack and smoke tests → `apps/web/test/stack/` and `apps/web/test/smoke/`; add the `stack` and `smoke` projects to `apps/web/vitest.config.ts`. Remaining `apps/api/test/integration/internal.test.ts` must be empty by now (ported in slices); if not, port the rest to `packages/core/test/`.
   - Update `e2e/playwright.config.ts` webServer command (`bun packages/testing/src/stack/server.ts` from the repo root) and root scripts (`test:integration`, `test:smoke`, `test:e2e`, `test:ambiente`).
5. Environment file: `git mv apps/api/.env.example apps/web/.env.example`; drop `PORT`, `CORS_ORIGINS`, `API_URL`; add `TRUST_PROXY_HEADERS`. Next and the scripts read `apps/web/.env`. Update `docs/plan/README.md` "Environment" if paths differ.
6. Delete `apps/api` (`git rm -r`). Remove `express`, `cors` and their types from the lockfile (`bun install`). Root `dev:api` script goes away; `dev` → `bun run --filter @crm/web dev`.
7. `bun run --filter @crm/web start:production` must run on Bun: scripts already use `bun --bun next`. Verify `Bun.password` works in a Route Handler (login stack test covers it).
8. Update CI (`.github/workflows/ci.yml`), `README.md` and `AGENTS.md` (layout, commands, env file location). Keep README in pt-BR for now (T25 translates).

## Done when

- `test -d apps/api` fails; `grep -rn "API_URL\|apps/api" --include=*.ts --include=*.tsx --include=*.json --include=*.yml --include=*.md . | grep -v node_modules | grep -v docs/` prints nothing outside history docs.
- Full gate passes.

## Commits

1. `refactor: relocate scripts and test support out of the api app`
2. `refactor!: remove the Express API in favor of Next.js route handlers`
3. `docs: describe the single-server layout`

## Carry-over from T31

- The stack run fails when a route of `apps/web/lib/rotas-api.ts` has no test (`global-stack.ts` teardown, `STACK_ROUTE_COVERAGE=1`). When the proxy allowlist is deleted, make the Route Handler files under `apps/web/app/api` the source of that table, keep the check, and remove the `apps/api/src/` prefix from `tools/ci/src/test-change-guard.ts` (with its test).
