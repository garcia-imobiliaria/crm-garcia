# Roadmap

Revised on 2026-10-13. The previous plan (28 tasks: merge Express into Next, Kysely, English rename, i18n, lint and JSDoc sweeps) was a technical program with no user-visible milestone. The safety net it built first (contracts, builders, stack and e2e tests, seed, accessibility, regression stages) is done and stays. The rest is re-sorted by one question: **does the agency's team use the CRM sooner, or with less risk, because of it?**

Product scope lives in `docs/ESCOPO.md` (pt-BR). This file is the single roadmap; [STATUS.md](STATUS.md) tracks execution.

**Agents start here:** read `AGENTS.md`, this file's [guardrails](#engineering-guardrails), then [M1.md](M1.md) and pick the first `todo` slice in [STATUS.md](STATUS.md) whose dependencies are done.

## How we work

**The user owns the product; agents own the implementation.**

| Who                | Owns                                                                                                                                                                 |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| User (product/SWE) | What gets built and in which order; accepting each slice (seeing it work); reviewing changes to auth, permissions, schema and anything involving money or real data. |
| Agent              | Turning an approved slice into code, tests and a short delivery note; raising product questions instead of guessing; keeping the debt register honest.               |

Every slice starts from a short spec, not step-by-step instructions. The agent decides the _how_; the spec fixes the _what_ and _done_:

```markdown
### <slice name>

- Problem: who is blocked or slowed, and how (one or two sentences).
- Acceptance: observable results a person can check in the app.
- Out of scope: what this slice deliberately does not do.
- Risks / questions: anything the user must decide before or during the work.
```

A slice is done when the acceptance items work in the running app, tests cover them (AGENTS.md _Test-first_), CI is green, and the user accepted it. Weekly, spend 20 minutes on: what shipped, what users said, which debt triggers fired.

## Engineering guardrails

Cheap, continuous rules instead of big clean-up sweeps later.

1. **CI green is not optional.** A red pipeline that everyone ignores protects nothing. Lint stays at zero once M1-01 lands, so any new finding fails the build.
2. **Leave touched code clean.** Files you change end with zero lint findings and real JSDoc on exports. No sweeps over files you did not need to touch.
3. **No silenced checks.** No `eslint-disable`, `@ts-ignore`/`@ts-expect-error`, `as any`, `as unknown as`, non-null `!` to dodge `undefined`, or relaxed config. `as const` and `satisfies` are fine.
4. **Test-first** as `AGENTS.md` describes: red, green, refactor; a bug fix starts with a failing regression test.
5. **Infrastructure freeze until M2 ends.** No new test, CI or build tooling unless a real failure shows the need. The current safety net is enough for this stage.
6. **Debt is written down with a trigger.** A shortcut goes into [Parked](#parked-debt-register) with what it costs and what event makes it due. When the trigger fires, it becomes a slice.
7. **Schema discipline starts at go-live.** Until the first deployment, schema changes are free ([decisions/pre-go-live-schema.md](decisions/pre-go-live-schema.md)). After it, migrations are append-only and convert data.
8. **Language stays as it is.** Identifiers, UI and domain docs in pt-BR; tooling, contributor docs and commits in English (`AGENTS.md`). No rename, no i18n.

## Milestones

| Milestone                       | Goal                                                                                  | Target           |
| ------------------------------- | ------------------------------------------------------------------------------------- | ---------------- |
| **M1 MVP in use**               | The team logs in at a real address and works with real properties, safely backed up. | after the product review (no date) |
| **M2 Adoption**                 | Fix what the team hits in the first two weeks; map and coordinates for real.          | by 2026-10-30    |
| **M3 Replace Imobzi publishing** | Public site on the domain and the OLX feed come from the CRM; Imobzi can be cancelled. | after M2         |
| **M4 Product modules**          | Leads and funnel, visits, contracts, rentals and finance, in the order the user sets. | after M3         |

### M1 — MVP in use

Scope cut: the **internal panel only**. Imobzi keeps feeding OLX and the current site until M3. Full slice specs, order and user-only steps: **[M1.md](M1.md)**.

**Re-planned on 2026-10-14:** deploy is on hold. Hermano keeps building on `main` (contracts since 2026-10-10), so `dev` first absorbs that work (M1-09), then the user reviews the product on a local stack with Hermano, who used Imobzi and drove the switch (M1-10). M1-04 and M1-05 stay done locally and resume, with M1-07 and M1-08, once the review settles the scope.

| ID    | Slice                                 | Outcome                                                                                       |
| ----- | ------------------------------------- | --------------------------------------------------------------------------------------------- |
| M1-01 | Green CI                              | Lint at zero (210 web errors today), guard paths match the code, pipeline green on GitHub.    |
| M1-02 | One source of truth for property data | Lot area, stage and owners stored once, fixed before real data makes it a data migration.     |
| M1-03 | Production-safe configuration         | Login limiter sees real client IPs; the apps refuse to start with unsafe production settings. |
| M1-04 | Deployable stack                      | Compose + Caddy on the free VM, only HTTPS exposed, uploads on a volume, pt-BR runbook.           |
| M1-05 | Backups that restore                  | Nightly dump and uploads to the agency's Google Drive, 14 days, one restore rehearsed.        |
| M1-06 | Two known UX gaps                     | "No permission" notice shown; closing confirmation survives the refresh.                      |
| M1-07 | Real data and accounts                | One-time Imobzi import, one account per person, reset e-mails from the agency.                |
| M1-08 | Acceptance with the team              | Manual checklist passes in production; go-live checkpoint done; `AGENTS.md` says live.        |
| M1-09 | Converge `main` into `dev`            | Hermano's contracts run on `dev` (TypeScript, tests, LibreOffice for PDF); `main` is merged.  |
| M1-10 | Product review on a local stack       | The user and Hermano walk through the panel locally; findings become slices or scope changes. |

### M2 — Adoption (weeks 2–3)

Driven by what the team reports. Known candidates, to be specced when picked:

- Google Maps with the agency's key, and coordinates for the existing properties (today none has a point; `docs/GUIA_ATIVACAO_E_PUBLICACAO.md`).
- Copy imported photos from Imobzi's servers to our storage. Today they are links to Imobzi; cancelling Imobzi could break every imported photo. Due before M3.
- Upgrade-with-data tests for migrations (due at the first migration after go-live, see guardrail 7).

### M3 — Replace Imobzi publishing

Public site on `garciaimoveis.com.br` (publication policy, address precision, privacy pages), public photo storage, OLX feed homologation and switch of integrator (`docs/TRANSICAO_PUBLICACAO.md`), portal leads into contacts. Business value: one system to maintain and the Imobzi subscription can end.

### M4 — Product modules

From `docs/ESCOPO.md`, ordered by the user when M3 is in sight: leads and sales funnel, visit scheduling, rentals and finance (needs discovery first), WhatsApp, market history, installable app.

## Parked (debt register)

Not scheduled. Each item comes back as a slice when its trigger fires.

| Item                                    | Cost of leaving it                                                       | Trigger                                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Typed SQL with Kysely ([decision](decisions/database-access.md)) | ~127 query results are unchecked type assertions.                       | A bug reaches users that typed queries would have caught, or a schema change touches more than ~10 queries. |
| Exact types for the other JSON columns  | Edit requests, archive snapshots and history use open records.           | The next change to one of those features (do it in that slice).                                          |
| Strict compiler options sweep           | A few pre-existing exceptions remain.                                    | Covered by guardrails 2 and 3 as files are touched; revisit if the count stops falling.                   |
| Incremental uploads backup              | `deploy/backup.sh` copies the whole uploads volume every night: 14 full copies on the server and on Drive. | Uploads volume over ~5 GB, or the server disk over 70% (`df -h /`); likely after M2 copies the Imobzi photos. |
| Cache Components and `instant` validation | Next 16 can warn in development when a navigation would block, but only with `cacheComponents: true`, which needs every `cookies()`/fetch path behind `<Suspense>` or `use cache`. Its validation is dev-only today, so it would not gate CI. | A panel page still feels slow to open after the shell fix, or Next ships a build-time validation level. |
| Visual snapshot tests | Layout regressions that keep roles and text intact (spacing, overlap) are caught only by the navigation spec's overlap check and by looking. | A layout regression reaches the team that the e2e suite did not catch. |
| Squash migrations into one baseline     | Thirteen files instead of one.                                           | Never on its own; only if a schema redesign happens before go-live.                                       |

## Dropped

Removed from the plan, with the reason, so they are not re-proposed by default:

- **Merge Express into Next.js.** `docs/ESCOPO.md` keeps business rules in the API so a future internal app can reuse them; two processes on one host are cheap. Revisit only if hosting forces a single process.
- **English database, code and URLs; i18n; English docs.** One agency, one language. The rename would touch every file for no user value.
- **JSDoc sweep, coverage thresholds, more CI stages.** Replaced by guardrails 1–2: zero lint, clean touched files.

## Decisions

Accepted by the user on 2026-10-13, D4 on 2026-10-14.

| ID  | Decision                                                                                                                                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Hosting (revised 2026-10-14, budget is zero):** an Oracle Cloud Always Free Arm VM in São Paulo (2 OCPU, 12 GB) with Docker Compose and Caddy for HTTPS; uploads on a disk volume. Free services only (Let's Encrypt, Google Drive backups, Healthchecks.io, UptimeRobot). OS security updates must be automatic. SST/serverless rejected: it would need S3 uploads, a managed database (not free) and a rewrite of the deploy. |
| D2  | **Source of truth:** the CRM, from go-live. Properties that must be published are also entered in Imobzi until M3. The Imobzi import runs once into the empty production database and never again (it has no conflict policy). |
| D3  | **Address:** `crm.garciaimoveis.com.br`. The public site keeps its current address until M3.                                                                                                                                      |
| D4  | **Deploy waits for the product review.** `main` is converged into `dev` and reviewed locally first (M1-09, M1-10); Hermano knows the product best and his work on `main` keeps arriving.                                          |

## Environment

```bash
bun install
bun run db:up                                # PostgreSQL 16 and Mailpit
cp apps/api/.env.example apps/api/.env       # first time only
bun run db:seed                              # realistic local data
```

Gate before any commit that touches code: `bun run format:check && bun run check && bun run lint && bun run test`, plus `test:integration`, `test:smoke` or `test:e2e` for the layer the change touches.

## Known external follow-ups

- `git push` from the development machine fails with `Permission denied (publickey)`; until that is fixed the user pushes, and CI only runs on what is pushed.
- Never run the Imobzi scripts or `db:init` on a non-empty database unless the user asks (`AGENTS.md`).
