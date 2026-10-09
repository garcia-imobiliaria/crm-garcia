# T25 — Documentation in English

Size M · Depends on: T24 · Workstream W12

## Goal

All repository documentation is English: `README.md`, `apps/web/README.md`, `docs/*.md` (scope, backlog, delivery notes, guides). `docs/plan/` is already English.

## Steps

1. Translate faithfully; keep dates, numbers, decisions and history. Update names, commands and paths to the current code (English routes, single server, Bun commands).
2. Rename files to English kebab-case with `git mv` (e.g. `docs/PENDENCIAS.md` → `docs/backlog.md`, `docs/ESCOPO.md` → `docs/scope.md`, `docs/GUIA_ATIVACAO_E_PUBLICACAO.md` → `docs/activation-and-deployment-guide.md`, delivery notes `docs/ENTREGA_<TOPIC>_<date>.md` → `docs/deliveries/<date>-<topic>.md`); fix links.
3. `AGENTS.md`: remove the pt-BR rule remnants; state that UI text lives in `apps/web/messages` with pt-BR as default.

## Done when

- `grep -rlE "[ãõçáéíóú]" --include=*.md . | grep -v node_modules | grep -v messages` prints nothing (quoted UI strings excepted).

## Commit

`docs: translate documentation to English`
