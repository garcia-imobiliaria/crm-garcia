# T26 — Lint at zero

Size M · Depends on: T25 · Workstream W10

## Goal

`bun run lint` reports zero errors and zero warnings in every workspace, except JSDoc findings (T27).

## Steps

1. `bun run lint 2>&1 | grep -E "error|warning" | grep -v "jsdoc/"` lists the backlog (at plan time mostly in `apps/web`: `consistent-type-definitions`, `prefer-nullish-coalescing`, `no-unnecessary-condition`, `no-unsafe-*`, `no-floating-promises`, `restrict-plus-operands`, `no-deprecated`, `no-misused-promises`).
2. Fix per rule, one commit per rule family. Autofix (`eslint --fix --rule ...`) only for rules whose fix is behavior-neutral (`consistent-type-definitions`, `prefer-nullish-coalescing` after checking the `ignorePrimitives` options, `prefer-includes`, `prefer-string-starts-ends-with`); review the diff of each.
3. Never disable or downgrade a rule (global rules).

## Done when

- Lint output contains only `jsdoc/*` findings; full gate passes.

## Commits

`fix(web): resolve <rule> findings` per rule family.
