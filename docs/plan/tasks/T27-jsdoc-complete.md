# T27 — JSDoc complete

Size M · Depends on: T26 · Workstream W10

## Goal

Every JSDoc finding is resolved with real documentation, in English.

## Steps

1. `bun run lint 2>&1 | grep "jsdoc/"` lists the backlog (`require-jsdoc`, `require-description`, `require-param`, `require-returns`).
2. For each item, read the code and write: one summary sentence saying what it does (not how), `@param name - meaning` for each parameter, `@returns` describing the value, `@throws` for `DomainError` codes a use case can throw. Components: summary says what it renders and when; props documented on the props type.
3. Do not document by restating names ("Gets the property" for `getProperty`): add the information a reader cannot see in the signature (access rules, side effects, units, invariants).

## Done when

- `bun run lint` reports zero errors and zero warnings in every workspace; full gate passes.

## Commits

One per workspace: `docs(<workspace>): complete JSDoc`.
