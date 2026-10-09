# T28 — Quality gates in CI

Size S · Depends on: T27 · Workstream W11

## Goal

CI enforces what the cycle achieved, so nothing regresses.

## Steps

1. Lint scripts run with `--max-warnings=0` in every workspace.
2. Coverage: `@vitest/coverage-istanbul` (V8 coverage is not available under Bun) for `packages/core`, `packages/shared`, `apps/web` unit and stack projects; measure, then set thresholds to the measured values rounded down to the nearest 5 % (never below 70 % lines for core). Upload the report as a CI artifact.
3. CI `verify` job: cache Bun's install cache; `integration` job: cache Playwright browsers; after migrations, run `bun run db:types` and fail if `git diff --exit-code packages/database/src/generated` shows changes (types out of date).
4. Add a CI step that fails when `docs/plan/STATUS.md` has a task `in progress` on `main` (the cycle must close cleanly), or remove the plan folder at the end of the cycle if the user prefers (ask).
5. Note for the user (not a task step): enable branch protection on `main` requiring the `verify` and `integration` jobs.

## Done when

- CI green on `dev` with all gates active.

## Commit

`ci: enforce zero warnings, coverage thresholds and fresh database types`
