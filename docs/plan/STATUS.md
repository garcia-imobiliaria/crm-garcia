# Status

Update at the end of every slice: status, commits, and anything the next slice needs that the code does not make obvious. Status values: `todo`, `in progress`, `done`, `blocked` (say why).

## M1 — MVP in use

| ID    | Slice                                  | Status | Commits | Notes                          |
| ----- | -------------------------------------- | ------ | ------- | ------------------------------ |
| M1-01 | Green CI | done | 64dd4e4 … 55dfb50, a8a562d, 6ccc835 | Web lint 210 errors / 9 warnings → 0 / 0 (API keeps 174 JSDoc warnings, not failing). Guard protects `apps/api/src`, `apps/web/app/api`, `packages/shared/src/contracts`. Showcase, catalog and ViaCEP responses parsed with schemas; `buscarApiObrigatoria` for pages that need data; photos e2e race fixed; stack env sets `WEB_APP_URL` (CI had no `.env`); deletion e2e flake fixed. First fully green GitHub run: 38432686508. **Manual check pending:** drag the property marker once with a real Maps key (`gmp-dragend` replaced `addListener`). |
| M1-02 | One source of truth for property data | done | 1ae9cae, c027179, 9c5b4e0 | Migration `014_fonte_unica_imovel.sql`: `dados_complementares` rejects `area_terreno`, `etapa`, `proprietarios`, `proprietario_id`; `situacao` limited to `lancamento`/`em_construcao`/`pronto`. Property body takes `area_terreno`, `situacao`, `proprietarios` (shares sum 100) at the top level. **Open before M1-07:** Imobzi's real `property_situation` values are unknown (unknown ones import as empty with a warning); `importar-proprietarios.ts` leaves every owner at 100 %, so co-owned properties sum over 100 and fail on edit. |
| M1-03 | Production-safe configuration | done | 61024df, 9e987c2, d9390ce, bb384db | Panel proxy forwards `X-Forwarded-For`; API trusts it via `TRUST_PROXY` (set `1` in production: client → Caddy → web → api). Both apps exit at boot with pt-BR problems on unsafe production config (`apps/api/src/configuracao.ts`, `apps/web/lib/configuracao.ts` + `instrumentation.ts`). For M1-04: `NODE_ENV=production` on api, never publish the api port, leave `SESSION_COOKIE_SECURE` unset. |
| M1-04 | Deployable stack | done locally, on hold (D4) | 896781c, bc885cf, ee59ed3 | `deploy/compose.yml` (db, api, web, caddy; only Caddy publishes 80/443; uploads, pgdata and certificates on named volumes; api runs `db:migrate` before start). Bun 1.4.2-slim pinned to `.bun-version`, non-root; api 273 MB, web 340 MB (Next standalone). Proved locally on `crm.localhost:8443`: `db:init`, `usuario:inicial`, checklist 1/3/4 through Caddy, photo survives down/up, api/db unreachable. Runbook `deploy/RUNBOOK.md` (deploys `main`). Monitor: UptimeRobot free. **Pending user:** VPS, DNS `A crm`, deploy key, `/etc/crm-garcia/producao.env`, first deploy. |
| M1-05 | Backups that restore | done locally, on hold (D4) | c217773, 55cd312, 7313887 | `deploy/backup.sh` (`pg_dump -Fc` + uploads tar + counts + SHA256SUMS, rclone to Drive, 14 kept locally and remotely, systemd timer 02:30 BRT, Healthchecks.io ping/fail) and `deploy/restore.sh` (refuses non-empty targets without `--substituir`, compares counts). Rehearsed 2026-10-13 on two local stacks: 40 properties / 71 photos / 80 contacts / 3 users match, photo bytes identical. **Pending user:** rclone with the owner's Google account, Healthchecks.io check, `backup.env`, enable the timer, first backup before real data. |
| M1-06 | Two known UX gaps | done | 82320eb, 0f54119, e0511ed | Notice on `/?aviso=sem-permissao` (`AvisoPainel`, `lib/avisos.ts`); closing confirmation via `?fechamento=` checked against the status. Pre-existing flaky e2e: `deletion-requests` "o gerente exclui direto" races the list rewriting `/` to `/?status=disponivel`. |
| M1-07 | Real data and accounts                 | todo   |         | Needs M1-04, M1-05, M1-10 and the two M1-02 import questions. User runs the import. |
| M1-08 | Acceptance with the team               | todo   |         |                                |
| M1-09 | Converge `main` into `dev` | done | 18d4f86 … 54972d5, merge of `main` | Hermano's contacts (earlier port) and contracts (3394baa … 7f0c069) run on `dev` in TypeScript: migrations 019 (contact qualification, one spouse) and 020 (contracts), `/api/contratos`, screens, Word filling without Word/PowerShell, PDF through LibreOffice. Docs: `docs/CONTRATOS.md`. **Not verified:** the real LibreOffice conversion (not installed here; tests use a fake `soffice`) and the look of the filled Word/PDF against Hermano's originals. **Before deploy:** install LibreOffice in the API image (`deploy/`). Left out on purpose: live preview, `.next-check-contratos` build output, `endereco_completo`. |
| M1-10 | Product review on a local stack        | todo   |         | User and Hermano; needs M1-09. |
| port  | Hermano's `main` work (b058c06, 2bad5b9) | done | 87d5e60 … c8ee303 | Map info window fix; complete contacts (documents with 45-day retention, photo, privacy, links, address suggestions via `GOOGLE_PLACES_API_KEY`), migrations 015–018. 5 bugs fixed with regression tests. **Pending:** user answers on contact visibility and retention; manual check of inline PDF view under the download CSP `sandbox`. Contracts ported later, see M1-09. |

## Done in the previous cycle

The safety net, all on `dev` (detailed task files in [tasks/](tasks/), full notes in the history of this file):

| Task | What exists now                                                                                                                                                                                       |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T01  | Zod contracts for every request and response in `packages/shared`; the panel parses every API response with them.                                                                                     |
| T02  | `packages/testing`: seeded Faker builders typed by the contracts, valid CPF/CNPJ/CEP, generated PNG and PDF.                                                                                          |
| T03  | Stack tests in `apps/api/test/stack/` drive the panel's `/api/*` with a real session cookie; in-process cases in `test/integration/internal.test.ts`.                                                  |
| T04  | `seedBaseline` (80 contacts, 40 properties, every status and purpose) for tests and `bun run db:seed` for development.                                                                                |
| T05  | 12 e2e domain specs plus accessibility; sessions created once in Playwright `globalSetup`.                                                                                                             |
| T32  | Text contrast fixed on 18 pages; `expectAccessible` has no exceptions.                                                                                                                                 |
| T31  | Test-first protocol in `AGENTS.md`; test-change guard (`tools/ci`); staged CI and nightly; route coverage check on the stack run; Firefox and phone smoke; manual checklist `docs/qa/checklist.md`. |

## Lessons that still apply

- **A contract is not verified until real responses parse with it.** Write contracts from the controller (`req.body`, `res.json(`), then prove them with a stack test.
- **Parsing hides absence.** `schema.parse` strips unknown keys: a test asserting a field is absent (privacy, hidden prices, `senha_hash`) reads the raw body.
- **Edit tests by reading them, never by script.** A scripted rewrite once weakened privacy assertions silently and was reverted.
- **Zod 4 under Bun/Vitest:** `import * as z from "zod"`; `z.email()`, `.loose()`, `z.iso.date()`, `z.uuid()`. Numeric columns arrive as strings (`pg` has no type parser).
- **Role-dependent fields** are optional in contracts on purpose (marketing never gets the exact address; non-owners never get owner data).
- **Stack tests** run serially in one fork and narrow by their own unique values (titles, cities), never global totals. The contacts list is name-ordered and capped at 50.
- **Login limiter budget per e2e run:** 3 (seed) + 5 (globalSetup) + about 10 UI logins, against 20 per 15 min.
- **e2e:** wait for network idle after `page.goto` (forms reset before hydration otherwise); Mailpit must run for `password-reset.spec.ts`.
- **Known API inconsistencies** (fix only when a slice touches them): the showcase response has no `sucesso` and uses `paginas`; `/caracteristicas` returns `tipos`; list and detail use different pagination keys; non-UUID ids answer 404 through the panel.
