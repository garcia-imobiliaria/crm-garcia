# Roadmap

Revised on 2026-10-13; Foundation milestone and managed hosting added on 2026-10-16; one Next.js app (D6) and Drizzle (D7) chosen on 2026-10-17, reversing two items of the old plan for a reason it lacked: one deployable before the first deploy. The previous plan (28 tasks: merge Express into Next, Kysely, English rename, i18n, lint and JSDoc sweeps) was a technical program with no user-visible milestone. The safety net it built first (contracts, builders, stack and e2e tests, seed, accessibility, regression stages) is done and stays. The rest is re-sorted by one question: **does the agency's team use the CRM sooner, or with less risk, because of it?**

Product scope lives in `docs/ESCOPO.md` (pt-BR). This file is the single roadmap; [STATUS.md](STATUS.md) tracks execution.

**Agents start here:** read `AGENTS.md`, this file's [guardrails](#engineering-guardrails), then [F.md](F.md) and [M1.md](M1.md), and pick the first `todo` slice in [STATUS.md](STATUS.md) whose dependencies are done.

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
3. **No silenced checks.** No `eslint-disable`, `@ts-ignore`/`@ts-expect-error`, `as any`, `as unknown as`, non-null `!` to dodge `undefined`, or relaxed config. `as const` and `satisfies` are fine. Since 2026-10-16 the linter enforces this (root `eslint.config.mjs`: inline disables are ignored and reported, `as unknown as` and `!` are errors); a `tools/ci` test keeps every workspace on the shared rules.
4. **Test-first** as `AGENTS.md` describes: red, green, refactor; a bug fix starts with a failing regression test.
5. **Infrastructure is bounded.** Milestone F ([F.md](F.md)) is the one window for deploy, storage, CI and structure work. After F, no new test, CI or build tooling until M2 ends unless a real failure shows the need.
6. **Debt is written down with a trigger.** A shortcut goes into [Parked](#parked-debt-register) with what it costs and what event makes it due. When the trigger fires, it becomes a slice.
7. **Schema discipline since go-live (2026-12-17).** Migrations are append-only, convert data and are never squashed. One that touches real data runs first on a production backup restored to a local stack (`AGENTS.md`, **Live since**).
8. **Language stays as it is.** Identifiers, UI and domain docs in pt-BR; tooling, contributor docs and commits in English (`AGENTS.md`). No i18n, and no rename until the trigger of **Generic code words in English** ([Ideas](#ideas-unscheduled)) fires.
9. **Only source enters git.** Generated output (code graphs such as `graphify-out/`, screenshots, build output), uploads and local data stay out; `.gitignore` covers them. Changes reach `dev` and `main` through PRs ([branches](decisions/branches.md)).
10. **Agent configuration earns its place.** `AGENTS.md` files and `docs/qa/README.md` are shared by every agent. A hook, skill, subagent or extra MCP server is added only when a repeated agent failure shows the need, like debt with a trigger.
11. **Readable code.** Descriptive names, modern syntax and named SQL columns, as `AGENTS.md` lists and the root `eslint.config.mjs` enforces. Rename with the TypeScript rename (editor or language service), which follows every reference, rather than text replacement.

## Milestones

| Milestone                       | Goal                                                                                  | Target           |
| ------------------------------- | ------------------------------------------------------------------------------------- | ---------------- |
| **F Foundation**                | Deploys itself from GitHub to a managed free tier; stateless runtime; files in object storage; structure that holds. | before the deploy resumes |
| **M1 MVP in use**               | The team logs in at a real address and works with real properties, safely backed up. | after F and the product review (no date) |
| **M2 Adoption**                 | Fix what the team hits in the first two weeks; map and coordinates for real.          | by 2026-10-30    |
| **M3 Replace Imobzi publishing** | Public site on the domain and the OLX feed come from the CRM; Imobzi can be cancelled. | after M2         |
| **M4 Product modules**          | Leads and funnel, visits, contracts, rentals and finance, in the order the user sets. | after M3         |

### F — Foundation

Re-planned on 2026-10-17: the API moves into the Next.js app (D6) and the database layer to Drizzle (D7) before the first deploy; order in [F.md](F.md).

Opened on 2026-10-16 from the project review: the VM deploy had no CD and left the team running a server; files on disk and in the database block any managed host; the API's layering had drifted; the first nightly run was red. Full slice specs and order: **[F.md](F.md)**.

| ID   | Slice                              | Outcome                                                                                              |
| ---- | ---------------------------------- | ---------------------------------------------------------------------------------------------------- |
| F-01 | Converge `main`, green nightly     | Hermano's administration agreements on `dev` without generated files; xmldom patched; nightly green; Dependabot. |
| F-02 | One storage for every file         | Photos and every `BYTEA` file behind one module; disk locally, S3-compatible in the cloud (R2 for staging); archive photos that last. |
| F-03 | Stateless runtime                  | Limits in PostgreSQL, scheduled retention endpoint, readiness check, JSON logs with request IDs.       |
| F-04 | PDF conversion as a service        | Gotenberg behind the existing `Conversor`; API image without LibreOffice.                             |
| F-05 | Continuous deployment (parked)     | Production deploy, re-specified once production hosting is decided.                                   |
| F-06 | Backups that run themselves        | Nightly dump and file sync; monthly automated restore drill into a Neon branch.                       |
| F-07 | Retire the VM path                 | One deploy story; pt-BR runbook for the cloud deployments.                                             |
| F-08 | API modules (superseded by F-14)   | `src/modulos/<dominio>/`, SQL only in repositories, lint ratchet; `contratos` first.                   |
| F-09 | Monorepo hygiene                   | `@crm/database` workspace, shared tsconfig and ESLint base, aligned versions.                          |
| F-10 | Docs that match the code           | Stale delivery notes and plans removed; feature docs grouped; short README.                            |
| F-11 | Security baseline                  | CSP and security headers, optimistic `proxy.ts` redirect, trigram index for the contact search.        |
| F-12 | Readable code rules                | `eslint.quality.mjs` in every workspace: descriptive names, modern syntax, guardrail 3 enforced; whole repository renamed to comply. |
| F-13 | Database on Drizzle                | `@crm/database`: Drizzle schema, generated migrations from one baseline, CI check for missing migrations. |
| F-14 | Domain package                     | `@crm/domain`: business rules and Drizzle repositories per module, free of HTTP and React. |
| F-15 | API into Next.js route handlers    | Same `/api/*` URLs served by Next; server components call the domain; `apps/api` and the proxy removed. |
| F-16 | Cloud deployments per branch       | Every pull request into `dev` and `dev` itself on Vercel and Neon, from GitHub Actions. |
| F-17 | Anonymized Imobzi data in the cloud | Hermano's local copy into the Neon branch `dev`, people's data replaced with stable fakes. |

### M1 — MVP in use

Scope cut: the **internal panel only**. Imobzi keeps feeding OLX and the current site until M3. Full slice specs, order and user-only steps: **[M1.md](M1.md)**.

**Re-planned on 2026-10-16:** the deploy moves to the managed stack of milestone F; M1-04 and M1-05 are superseded by F-05 and F-06, and M1-07 and M1-08 run on it. M1-11 collects the pre-review findings.

**Re-planned on 2026-10-14:** deploy is on hold. Hermano keeps building on `main` (contracts since 2026-10-10), so `dev` first absorbs that work (M1-09), then the user reviews the product on a local stack with Hermano, who used Imobzi and drove the switch (M1-10). M1-04 and M1-05 stay done locally and resume, with M1-07 and M1-08, once the review settles the scope.

| ID    | Slice                                 | Outcome                                                                                       |
| ----- | ------------------------------------- | --------------------------------------------------------------------------------------------- |
| M1-01 | Green CI                              | Lint at zero (210 web errors today), guard paths match the code, pipeline green on GitHub.    |
| M1-02 | One source of truth for property data | Lot area, stage and owners stored once, fixed before real data makes it a data migration.     |
| M1-03 | Production-safe configuration         | Login limiter sees real client IPs; the apps refuse to start with unsafe production settings. |
| M1-04 | Deployable stack                      | Superseded by F-05 (was Compose + Caddy on a VM).                                              |
| M1-05 | Backups that restore                  | Superseded by F-06 (was a VM timer with Google Drive copies).                                 |
| M1-06 | Two known UX gaps                     | "No permission" notice shown; closing confirmation survives the refresh.                      |
| M1-07 | Real data and accounts                | One-time Imobzi import, one account per person, reset e-mails from the agency.                |
| M1-08 | Acceptance with the team              | Manual checklist passes in production; go-live checkpoint done; `AGENTS.md` says live.        |
| M1-09 | Converge `main` into `dev`            | Hermano's contracts run on `dev` (TypeScript, tests, LibreOffice for PDF); `main` is merged.  |
| M1-10 | Product review on a local stack       | The user and Hermano walk through the panel locally; findings become slices or scope changes. |
| M1-11 | Pre-review fixes                      | The four "corrigir antes" findings of the agent pre-review fixed; its product questions answered. |

### M2 — Adoption (weeks 2–3)

Driven by what the team reports. Known candidates, to be specced when picked:

- Google Maps with the agency's key. Since 2026-10-16 the Imobzi import brings coordinates and features when Imobzi has them; geocode only the properties still without a point.

### M3 — Replace Imobzi publishing

Public site on `garciaimoveis.com.br` (publication policy, address precision, privacy pages), public photo storage, OLX feed homologation and switch of integrator (`docs/TRANSICAO_PUBLICACAO.md`), portal leads into contacts. Business value: one system to maintain and the Imobzi subscription can end.

**2026-12-17:** the public site is live on `garciaimoveis.com.br` and open to search engines (sitemap, canonical URLs, Open Graph). Still open: the OLX feed and integrator switch, portal leads, and clean URLs without `/site` (to decide).

### M4 — Product modules

From `docs/ESCOPO.md`, ordered by the user when M3 is in sight: leads and sales funnel, visit scheduling, rentals and finance (needs discovery first), WhatsApp, market history, installable app.

## Parked (debt register)

Not scheduled. Each item comes back as a slice when its trigger fires.

| Item                                    | Cost of leaving it                                                       | Trigger                                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Exact types for the other JSON columns  | Edit requests, archive snapshots and history use open records.           | The next change to one of those features (do it in that slice).                                          |
| Strict compiler options sweep           | A few pre-existing exceptions remain.                                    | Covered by guardrails 2 and 3 as files are touched; revisit if the count stops falling.                   |
| Cache Components and `instant` validation | Panel pages other than Contatos, Contratos, Imóveis, Arquivo and the property page (which shows an outline) wait for all their data before showing a heading; each can get the Contatos pattern (`apps/web/AGENTS.md`) without the setting. Tried on 2026-12-23 with Next 16.5.3 (#148) and left off. `cacheComponents: true` rejects `runtime` in `app/api/[...path]/route.ts` and fails the prerender of 38 routes: the panel layout and the sign-in pages read cookies outside `<Suspense>` ("encountered uncached or runtime data"; `data-tema` cannot wait behind a fallback without a flash of the wrong theme), and `site/layout.tsx` calls `new Date()`. With `instant = false` on every page and layout it builds, but responses start before the page runs: no session answers 200 instead of 307 to `/login`, and a missing property on the public site answers 200 instead of 404. | Next can send the status of a request-time `redirect()`/`notFound()` with Cache Components on, or the session check and the public 404 move to `proxy.ts` for another reason. |
| Visual snapshot tests | Layout regressions that keep roles and text intact (spacing, overlap) are caught only by the navigation spec's overlap check and by looking. | A layout regression reaches the team that the e2e suite did not catch. |
| Squash migrations into one baseline     | Nineteen files instead of one.                                           | Never on its own; only if a schema redesign happens before go-live.                                       |
| PR preview environments                 | A PR is checked locally or on staging only.                              | Two people's PRs wait on manual review at the same time. Neon branch plus a tagged Cloud Run revision per PR. |
| Sentry (free plan)                      | Errors are read in Cloud Error Reporting, without browser errors or user context. | An error reaches the team that the logs did not explain.                                          |
| knip in CI                              | `bun run knip` (no dependency, `bunx`) reports 2 unused components, 18 unused exports, 21 unused types and 3 unused devDependencies; it is report-only. | The findings reach zero (F-09); then it joins the `verify` CI job. |
| xmldom 0.9                              | 0.8 is the maintained LTS line; 0.9 parses more strictly.                | 0.8 stops getting fixes, or a parsing bug in a model.                                                     |

## Ideas (unscheduled)

From the review of 2026-10-16. Not commitments; each becomes a slice only when the user picks it.

- **Property videos:** upload and play videos, with ffmpeg to compress them; needs storage, processing time and large uploads (asked on 2026-11-24, left out of F-02).
- **Agent QA on staging:** a scheduled cloud agent runs the visual pass of `docs/qa/README.md` against staging each night and files an issue with screenshots for what it finds.
- **Audit log and LGPD:** triggers record who changed what in properties, contacts and agreements; a contact can be exported or erased on request.
- **Search:** `unaccent` full-text plus trigram search over properties and contacts ("casa 3 quartos Cabo Branco").
- **Image variants on upload:** sized and WebP copies for the public site (M3) and portals.
- **Contracts as schemas:** JSON Schema or OpenAPI generated from the zod contracts (`z.toJSONSchema`) for docs and future clients.
- **Data quality panel:** properties without coordinates, photos, owners or price; contacts without CPF or phone.
- **Feature flags** in a table, to ship Hermano's and agents' work dark and turn it on per profile.
- **OpenTelemetry** traces to Cloud Trace when a page is slow and logs do not say why.
- **Generic code words in English** (agreed on 2026-12-23, not urgent), so the code reads the same everywhere. Users see no difference.
  - Only programming words change (`carregar` → `load`, `erro` → `error`). Business terms stay in pt-BR as `GLOSSARY.md` defines them (`imovel`, `corretor`, `repasse`).
  - The database, the API (routes and fields such as `sucesso` and `mensagem`) and page addresses stay as they are.
  - One folder at a time, in PRs with only renames, using the TypeScript rename. New code follows the new rule from the day the work starts, not before; `AGENTS.md` changes in the first of those PRs.
  - Starts when a developer who does not read Portuguese joins, or when M2–M4 are done and few PRs are open. Size on 2026-12-23: about 580 files, 90,000 lines and 440 `crm-*` classes. No issue until it is scheduled.
- **Needs budget:** portal descriptions written by Claude from the property fields; natural-language search; reading external contract PDFs to fill their metadata.

## Dropped

Removed from the plan, with the reason, so they are not re-proposed by default:

- **English database, API, URLs and business terms; i18n.** One agency, one language: a full port would touch every file and live data for no user value. Generic code words are a separate idea ([Ideas](#ideas-unscheduled)).
- **Spell checking (cspell).** Spiked on 2026-10-16: identifiers are pt-BR without accents (`versao`, `usuario`), so the pt-BR dictionary flags 389 of them; keeping it quiet needs a project dictionary of hundreds of words for little gain.
- **JSDoc sweep, coverage thresholds, more CI stages.** Replaced by guardrails 1–2: zero lint, clean touched files.

## Decisions

Accepted by the user on 2026-10-13, D4 on 2026-10-14, D1 (revised) and D5 on 2026-10-16, D6, D7 and D1 (revised again) on 2026-10-17, D1 (revised a third time) on 2026-11-23, D8 and D9 on 2026-11-24.

| ID  | Decision                                                                                                                                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Hosting (revised 2026-10-16, 2026-10-17 and 2026-11-23, budget is zero):** every pull request into `dev` and `dev` itself deploy to Vercel Hobby and Neon free from GitHub Actions, with anonymized Imobzi data; production hosting is decided before go-live (the Cloud Run plan is parked). Details: [decisions/hosting.md](decisions/hosting.md). |
| D2  | **Source of truth:** the CRM, from go-live. Properties that must be published are also entered in Imobzi until M3. The Imobzi import runs once into the empty production database and never again (it has no conflict policy). |
| D3  | **Address:** `crm.garciaimoveis.com.br`. The public site keeps its current address until M3.                                                                                                                                      |
| D4  | **Deploy waits for the product review.** `main` is converged into `dev` and reviewed locally first (M1-09, M1-10); Hermano knows the product best and his work on `main` keeps arriving.                                          |
| D5  | **Branches:** `dev` integrates and `main` is protected; everyone branches from `dev` and merges through PRs with CI green; `main` only takes PRs from `dev`. Details: [decisions/branches.md](decisions/branches.md). |
| D6  | **One Next.js app:** the API's routes become Next.js route handlers and its rules move to `packages/domain`; one deployable, no proxy. Reverses the dropped "merge Express into Next.js". Details: [decisions/architecture.md](decisions/architecture.md). |
| D7  | **Drizzle** for database access, with migrations generated from the TypeScript schema (one baseline replaces the 19 SQL files before go-live). Replaces the parked Kysely choice. Details: [decisions/database-access.md](decisions/database-access.md). |
| D8  | **Releases:** one version for the project, below 1.0.0 until the user decides otherwise; `CHANGELOG.md`, and a tag and GitHub Release when a release PR reaches `main`. Details: [decisions/releases.md](decisions/releases.md). |
| D9  | **Storage:** one table of stored objects, deleted when nothing refers to them; S3-compatible (R2 for staging), environment prefixes, photos as JPEG once, documents untouched. Details: [decisions/storage.md](decisions/storage.md). |

## Environment

```bash
bun install
bun run db:up                                # PostgreSQL 16 and Mailpit
cp apps/api/.env.example apps/api/.env       # first time only
bun run db:migrate                           # creates the schema in the empty database
bun run db:seed                              # realistic local data
```

Gate before any commit that touches code: `bun run format:check && bun run check && bun run lint && bun run test`, plus `test:integration`, `test:smoke` or `test:e2e` for the layer the change touches.

## Known external follow-ups

- **Imobzi is no longer paid (user, 2026-11-24).** Its API answers 401. The plan above still says that Imobzi feeds OLX and the current site until M3 (M1 scope, D2, M3): whether the listings and the site are still up is unknown, and the user decides what changes once Hermano answers. M1-07 depends on Hermano's local copy, which may be the only source of the data.

- **GitHub organization (done 2026-12-21).** The repository is `garcia-imobiliaria/crm-garcia`, public, on the free plan (the user chose a public repository instead of the Team plan of 2026-12-17). The branch rulesets of [decisions/branches.md](decisions/branches.md) are enforced; secret scanning with push protection and Dependabot security updates are on, and workflows of outside contributors wait for approval. Production images now live under `ghcr.io/garcia-imobiliaria/crm-garcia`: images built before the move stay under the old owner, so a rollback to a commit before the move needs a new build.

- Never run the Imobzi scripts unless the user asks (`AGENTS.md`).
