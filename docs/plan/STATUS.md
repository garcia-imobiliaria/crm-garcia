# Status

Update this file at the end of every task (see [README.md](README.md#how-to-execute-a-task)). Notes are for the next executor: anything a later task needs to know that is not obvious from the code.

| ID  | Status | Commits | Notes |
| --- | ------ | ------- | ----- |
| T01 | todo   |         |       |
| T02 | todo   |         |       |
| T03 | todo   |         |       |
| T04 | todo   |         |       |
| T05 | todo   |         |       |
| T06 | todo   |         |       |
| T07 | todo   |         |       |
| T08 | todo   |         |       |
| T09 | todo   |         |       |
| T10 | todo   |         |       |
| T11 | todo   |         |       |
| T12 | todo   |         |       |
| T13 | todo   |         |       |
| T14 | todo   |         |       |
| T15 | todo   |         |       |
| T16 | todo   |         |       |
| T17 | todo   |         |       |
| T18 | todo   |         |       |
| T19 | todo   |         |       |
| T20 | todo   |         |       |
| T21 | todo   |         |       |
| T22 | todo   |         |       |
| T23 | todo   |         |       |
| T24 | todo   |         |       |
| T25 | todo   |         |       |
| T26 | todo   |         |       |
| T27 | todo   |         |       |
| T28 | todo   |         |       |

Status values: `todo`, `in progress`, `done`, `blocked` (write the reason in Notes and stop).

## Baseline at plan time

- Branch `dev`. Unit 20 (api) + 5 (web), integration 42, smoke 1, e2e 8: all passing.
- Lint: api 0 errors / 299 warnings (jsdoc param/returns); web 155 errors / 89+ warnings (type-aware rules and jsdoc). e2e clean.
- Lint rules still disabled in `apps/api/eslint.config.mjs` and `apps/web/eslint.config.mjs`, `eslint-disable` comments and `as unknown as` casts in tests: inventoried in T19.
