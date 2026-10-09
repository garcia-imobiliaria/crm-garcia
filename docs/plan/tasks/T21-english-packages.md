# T21 — English code in packages and tests

Size L · Depends on: T20 · Workstream W8

## Goal

Every identifier and file name in `packages/*`, `tools/*`, test code and `e2e` is English per [glossary.md](../glossary.md). User-facing strings (messages) stay pt-BR until T23–T24.

## Steps

1. Files: rename with `git mv` using the glossary's "Core modules" table and the domain terms for anything not listed (kebab-case file names).
2. Identifiers: functions, variables, parameters, types, interfaces, constants, test titles' code references. Use the editor-safe approach: rename one module at a time, run `bun run check` after each, commit per package when green.
3. Test titles: translate to English (they are developer-facing).
4. Comments: translate to English while keeping meaning; delete comments that only restated the code.

## Done when

- `bun run check`, `bun run lint`, `bun run test`, `test:integration`, `test:smoke`, `test:e2e` pass.
- No Portuguese identifiers remain. Check with `grep -rnwE "imovel|imoveis|contato|contatos|usuario|perfil|arquivo|caracteristica|fechamento|vitrine|corretor|captador|proprietario" packages tools e2e --include=*.ts | grep -v node_modules` and review each hit: only text inside user-facing string literals may remain (they move to catalogs in T23–T24).

## Commits

One per package: `refactor(core): use English identifiers`, `refactor(database): …`, `refactor(shared): …`, `refactor(testing): …`, `refactor(tools): …`, `test: use English identifiers and titles`.
