# F — Foundation

Opened on 2026-10-16, after the review of the project state ([README](README.md#milestones)). Goal: the CRM deploys itself from GitHub to a managed free tier, keeps no state on a single machine, and has the structure agents and people can extend without the drift seen so far. It runs **before** the deploy resumes and alongside the product review (M1-10, M1-11).

Decisions: [hosting](decisions/hosting.md) (D1 revised), [branches](decisions/branches.md) (D5), [architecture](decisions/architecture.md) (D6: one Next.js app with a domain package) and [database access](decisions/database-access.md) (D7: Drizzle). Work on a slice as [M1.md](M1.md#working-on-a-slice) describes.

**Re-planned on 2026-11-23:** every pull request and `dev` deploy to Vercel and Neon now, with anonymized Imobzi data ([hosting](decisions/hosting.md), D1 revised). F-07 runs first, F-16 is re-scoped to the cloud deployments and no longer waits on F-15, F-02 and F-04, and F-17 brings the anonymized import. F-05 and F-06 wait for the production decision.

**Re-planned on 2026-10-17:** the API moves into the Next.js app and the database layer moves to Drizzle before the first deploy, so the deploy ships one app instead of two. New slices F-13 to F-16; F-08 is superseded by F-14.

Order:

1. Done: F-01, F-12, F-13, F-14.
2. **F-07** retire the VM path and **F-16** cloud deployments per branch (one pull request).
3. **F-17** anonymized Imobzi import into the cloud.
4. **F-02** storage (then photos in the import), **F-03** stateless runtime, **F-04** Gotenberg, **F-15** API into route handlers.
5. **F-05** production deploy and **F-06** backups, once production hosting is decided.
6. F-09 to F-11 interleave; F-11's headers and `proxy.ts` land with F-15.

---

### F-01 Converge `main` and a green nightly

- **Problem:** `main` gained a commit outside the PR flow (5afd8a6, administration agreements) with generated output and uploads in it, and a red CI. The first nightly run failed (xmldom advisories, repeated e2e hitting the login limiter, non-unique titles).
- **Acceptance:**
  - `main` merged into `dev` without `graphify-out/` or uploads; `.gitignore` covers `**/uploads/` and `graphify-out/`.
  - The administration agreement keeps the guardrails (no non-null `!`, JSDoc on the new functions) and its doc lives in `docs/CONTRATOS.md`. A stack test proves an agent (`corretor`) never receives the bank snapshot (raw body).
  - `@xmldom/xmldom` on a release with no known high advisory; `bun audit --audit-level=high` clean.
  - Nightly runs the browser suite three times on fresh stacks; every job on `ubuntu-24.04`; GitHub actions on their Node 24 majors (the workflow tests assert both).
  - Dependabot opens grouped weekly PRs into `dev` for Bun packages and actions.
- **Out of scope:** xmldom 0.9 (API changes), new CI stages.

### F-02 One storage for every file

Revised on 2026-11-24 with the user. The design and its reasons are in [storage.md](decisions/storage.md) (D9).

- **Problem:**
  - Property photos are on the API's disk, which Vercel loses. Documents, contact photos and contract files are `BYTEA` in PostgreSQL, which Neon's free 0.5 GB cannot hold.
  - Archive events keep only photo links: removing a photo from the gallery deletes the file the event shows, and nobody can open an archived photo once its property is deleted. Reopening an event can leave two properties sharing a file. Deleting a property leaves its photo files behind.
  - Five file kinds go through about 820 lines in seven files that repeat the same checks, reads and headers.
- **Facts checked on 2026-11-24:** R2 free plan: 10 GB-month, 1 million writes, 10 million reads, free egress ([pricing](https://developers.cloudflare.com/r2/pricing/)); no region in South America, and location hints are best effort ([location](https://developers.cloudflare.com/r2/reference/data-location/)); keys scope to a bucket, the pages read mention no prefix scope ([tokens](https://developers.cloudflare.com/r2/api/tokens/)). Vercel Functions take bodies up to 4.5 MB, and responses up to 4.5 MB unless streamed ([limits](https://vercel.com/docs/functions/limitations)). MinIO's images and repository are discontinued.

#### F-02a Storage, in four pull requests

1. **Proof** (not merged): on a deployed preview, `S3Client` writes, streams and deletes, and `Bun.Image` re-encodes; locally, `S3Client` works with SeaweedFS, or Garage if it does not. Report before going on; stop if it fails.
2. **Module, property photos, archive:**
   - `packages/domain/src/armazenamento` owns size and real-type checks, storing, streaming, deletion and response headers, with a disk and an S3 driver. One test suite runs on both. Nothing else touches uploaded files.
   - Table of stored objects (`objeto`, size, type, hash). The object's row is committed, then the file is written, then the change refers to it, so a crash at any point leaves something the cleanup can find. What nothing refers to is deleted right after the commit, and a cleanup removes anything unreferenced for over an hour. The cleanup runs after deletions until F-03 schedules it.
   - A photo has an `objeto` **or** an outside link, enforced by the database, and the contract says which. Served from `/api/fotos/:id`, streamed, `private, max-age=86400`.
   - Archive events get photo rows that cannot change afterwards; the JSON loses `fotos`. An archived photo is visible to whoever can open the event.
   - A photo over 2560 px or 1.5 MB is re-encoded as JPEG quality 82 (`Bun.Image`), without metadata.
3. **The four document kinds:** property documents, contact documents, contact photos, contract files. Documents are stored byte for byte. `contrato_arquivos` becomes `contrato_documentos`, with routes and contracts. The migration **refuses to run** if any of the four tables holds rows: Hermano's copy is the only source of the real files.
4. **Staging:** R2 bucket (private, `enam`), secrets, a rule that deletes `preview/` objects after 30 days, the runbook, and the seed with photos.

- **Acceptance across them:**
  - Keys start with the environment (`staging/`, `preview/<branch>/`, `local/`); an environment only deletes under its own prefix. The cleanup skips the others.
  - Uploads stop with a clear message when stored objects reach the limit (8 GB by default).
  - On Vercel the API refuses to start with the disk driver. Documents and contact photos stay `no-store`.
  - Existing upload, download and permission tests keep their assertions, except for renamed addresses.

#### F-02b Shrink photos in the browser

- **Acceptance:** the panel sends property photos as JPEG of at most 2560 px, without GPS data. A file still too large for the host gets a clear pt-BR message before the upload starts. PDFs over 4.5 MB fail on Vercel until the production host is chosen.

#### F-02c Fetch the Imobzi photos

- **Condition:** Hermano's links still open. If so, downloading comes before everything else.
- **Acceptance:** a script keeps the originals, unchanged, on a disk outside the repository, can be re-run, and counts failures. Compressed copies are imported from that folder. ffmpeg may be used here.

- **Out of scope:** video uploads, thumbnails and WebP (M3), compressing PDFs or Word files, direct uploads with presigned URLs, the PDF cache (F-04), squashing migrations.
- **Open, with the production host:** where clients' personal documents live. R2 has no Brazilian region, and LGPD's international transfer rules need legal advice. Only property photos may reach the cloud before that.
- **User actions:** a Cloudflare account with R2, the bucket, a key limited to it and the GitHub secrets. Hermano must not pull or migrate until his copy is confirmed.

### F-03 Stateless runtime

- **Problem:** the API assumes one long-lived process (the same code moves into the Next.js app in F-15): the login limiter is a `Map` (`middlewares/limitarLogin.ts`), document retention is a `setInterval` (`services/retencaoDocumentosContatos.ts`), `/health` does not touch the database, and logs are bare `console.*` without request IDs or stacks. Cloud Run scales to zero, may run more than one instance and throttles CPU between requests.
- **Acceptance:**
  - Rate limits live in PostgreSQL (one table, atomic upsert) and cover login, password reset and the other public `POST`s. The existing limiter tests keep their assertions.
  - Retention runs through an authenticated cron route of the app, called on a schedule (Cloud Scheduler, a GitHub Actions cron, or Vercel Cron on the preview), keeping its advisory lock.
  - `/health` (process) and `/health/pronto` (database reachable, migrations current).
  - One JSON line per request and per error on stdout, with request ID (`X-Request-Id` accepted or generated), route, status, duration and, on errors, the stack. No new dependency unless the platform API falls short.
  - The app finishes in-flight requests on `SIGTERM` (Next's standalone server; checked once on Cloud Run).
- **Out of scope:** tracing, metrics dashboards.

### F-04 PDF conversion as a service

- **Problem:** LibreOffice inside the API image makes it 801 MB (273 MB without), ties PDF conversion to the API's memory, and CI installs LibreOffice with apt (cached per runner image since PR #8). The image has Writer only, so the vistoria PDF (an `.xlsx` through `pdfDePlanilha`) fails there with a 503; local runs work because a full LibreOffice has Calc.
- **Acceptance:**
  - A Gotenberg container (LibreOffice behind HTTP) implements the existing `Conversor` seam (`services/conversaoPdf.ts`, in `packages/domain` after F-14); the local `soffice` converter stays for development without containers.
  - No app image carries LibreOffice. CI runs the real-conversion integration test against a Gotenberg service container.
  - The fonts embedded in the models still render (the existing `contratosPdfLibreOffice` checks pass against Gotenberg).
  - Both Word (`pdfDeWord`) and spreadsheets (`pdfDePlanilha`, the vistoria checklist) convert through the service, each with a real-conversion test.
  - The PDF disk cache (`PDF_CACHE_DIR`, a compose volume today) is dropped or kept per instance only: a managed runtime has no durable disk (see F-03), so it must not be required for correctness.
- **Out of scope:** changing the models; caching PDFs across instances.
- **Risks / questions:** cold start of the PDF service adds seconds to the first conversion after idle time.

### F-05 Continuous deployment to the managed stack

Parked on 2026-11-23: previews and staging run on Vercel and Neon (F-16); this slice is re-specified once production hosting is decided.

- **Problem:** the only deploy path is SSH into a VM and build there (`deploy/RUNBOOK.md`). Nothing ships on merge, and a rollback means rebuilding an old commit.
- **Acceptance:**
  - `deploy.yml`: on push to `dev` deploy **staging**, on push to `main` deploy **production** (GitHub Environment with the user as required reviewer).
  - Steps: build the app image once per commit SHA, push to Artifact Registry (cleanup policy keeps the last few), run `drizzle-kit migrate` as a Cloud Run Job, deploy `pdf` and `web`, smoke-test the new revision, then shift traffic. Rollback is moving traffic to the previous revision (written in the runbook).
  - GitHub authenticates to Google with Workload Identity Federation (no stored keys). Secrets live in GitHub Environments.
  - Only `web` is public; `pdf` requires a shared secret (or a Google ID token when both run on Cloud Run).
  - `crm.garciaimoveis.com.br` serves production over HTTPS.
  - The workflow shape is asserted by `tools/ci` tests like the other workflows.
- **Out of scope:** PR preview environments (Parked), multi-region.
- **Risks / questions:** the custom domain mechanism in São Paulo (Cloud Run domain mapping, Firebase Hosting, or a Cloudflare proxy) and free-tier region pricing are verified first ([hosting](decisions/hosting.md#verify-on-setup)).
- **User actions:** Google Cloud project with billing (free tier, budget alert at R$ 1), Neon and Cloudflare accounts, the DNS record, Hermano enabling the GitHub Environment and branch protection (repository admin).

### F-06 Backups and a restore drill that run themselves

- **Problem:** the VM backup scripts assume a host with a volume and a timer. On the managed stack the database is Neon (short point-in-time window on the free plan) and the files are in R2.
- **Acceptance:**
  - Nightly GitHub Actions job: `pg_dump -Fc` of production verified with `pg_restore --list`, plus a sync of the files bucket, into a separate backup bucket with 14 days of retention (lifecycle rule) and its own credentials; Healthchecks.io ping on success and failure.
  - Monthly job: restores the latest dump into a temporary Neon branch and compares counts (properties, photos, contacts, users, agreements), reusing the logic of `deploy/backup-lib.sh` and its tests; the branch is deleted afterwards.
  - The runbook explains a manual restore of a chosen date.
- **Out of scope:** encryption beyond the providers' own; a copy on Google Drive (add only if the user asks).

### F-07 Retire the VM path

- **Problem:** two deploy stories confuse people and agents.
- **Acceptance:** `deploy/compose.yml`, `Caddyfile`, the systemd units and the VM backup scripts are removed; the Dockerfiles stay; `deploy/backup-lib.sh` and its tests stay for F-06; `deploy/RUNBOOK.md` is rewritten in pt-BR for the cloud deployments of F-16 (setup, deploy, rollback, logs, first admin). M1-04 and M1-05 are marked superseded in STATUS.

### F-08 API modules (superseded by F-14)

Kept for history. The modules now live in `packages/domain` (F-14), and the routes in Next.js route handlers (F-15).

- **Problem:** 15 of 18 controllers run SQL (154 `.query(` calls); services hold only about 28; one router (`routes/imovelRoutes.ts`) wires every domain. `AGENTS.md` says controllers parse, services hold rules and SQL stays parameterized, but nothing enforces where SQL lives, so each slice adds to the drift.
- **Acceptance:**
  - Layout `apps/api/src/modulos/<dominio>/` with `rotas.ts`, `controller.ts`, `servico.ts`, `repositorio.ts` (SQL only there); shared code stays in `src/` (`db`, `middlewares`, `configuracao`).
  - ESLint `no-restricted-imports` forbids `db/pool` outside repositories and scripts. Files not yet moved are listed in the config as a ratchet that only shrinks; a `tools/ci` test fails if the list grows.
  - `contratos` moves first (`git mv`, then split), since it is the most active area; other domains move when a slice touches them.
  - `apps/api/AGENTS.md` describes the layout and how to add an endpoint.
- **Out of scope:** a query builder (Kysely stays Parked); changing behavior while moving.

### F-09 Monorepo hygiene

- **Problem:** six workspaces have independent `tsconfig`s with different module settings; six ESLint configs repeat each other; versions drift (`@types/nodemailer` 8 against `nodemailer` 10, two ESLint ranges, `eslint-config-next` behind `next`); `engines` says Bun `>=1.3` while `.bun-version` pins 1.4.3.
- **Acceptance:**
  - `tsconfig.base.json` with the shared strict options; each workspace extends it and keeps only what differs.
  - One root `eslint.config.mjs`: the shared rules plus each workspace's differences, scoped by path.
  - Shared versions declared once (Bun workspace catalogs, if the pinned Bun supports them) and the drift above fixed; `engines.bun` matches `.bun-version`.
- **Out of scope:** project references and build steps for `packages/*` (they stay source-only).

### F-10 Docs that match the code

- **Problem:** `docs/` has 17 loose files; several are delivery notes or plans that the roadmap replaced (`ENTREGA_*`, `2026-09-27-interface.md`, `DIAGNOSTICO.md`, `PENDENCIAS.md`, `PLANO_EVOLUCAO.md`, `GUIA_ATIVACAO_E_PUBLICACAO.md`, `TRANSICAO_PUBLICACAO.md`). Agents read them as current.
- **Acceptance:** open items in them move into the roadmap (M2/M3) or `docs/ESCOPO.md`; the files are removed (git history keeps them); feature docs move to `docs/funcionalidades/` (`git mv`); the root README becomes a short quick start pointing to `AGENTS.md`, `docs/ESCOPO.md` and `docs/plan/`.

### F-11 Security baseline

- **Problem:** the panel and the public site send no Content-Security-Policy, frame protection or Permissions-Policy (only Caddy added a few headers, and Caddy leaves with F-07); panel routes rely on each page calling the API to redirect anonymous visitors; the contact search runs `ILIKE '%x%'` with no index.
- **Acceptance:**
  - Next sends CSP (with nonces where inline scripts need them), `frame-ancestors 'none'`, Permissions-Policy, `X-Content-Type-Options` and HSTS for the panel and the site; an e2e check asserts the headers and that pages still work (Maps included).
  - `proxy.ts` redirects requests without the session cookie on panel routes to `/login` (optimistic; the API stays the authority).
  - `pg_trgm` indexes for the contact search columns.
- **Out of scope:** WAF, bot protection.

### F-12 Readable code rules

- **Problem:** 1,808 one-letter names in 198 files, promise chains, `SELECT *`, and guardrail 3 written down but not enforced (the API turned `no-non-null-assertion` off; 17 `!` and `as unknown as` remained).
- **Acceptance:**
  - `eslint.quality.mjs` at the root, used by every workspace (a `tools/ci` test fails if one stops using it): `id-length` (3+, a few whole-word exceptions), `unicorn/prevent-abbreviations` with pt-BR-aware settings, `catch (erro)`, no `.then`/`.catch`/`.finally`, no `as unknown as`, no `SELECT *`, no non-null `!`, modern-syntax rules, inline disables ignored and reported.
  - The repository complies with zero lint errors; renames through the TypeScript language service; all suites green.
  - `bun run knip` (via `bunx`, no dependency) reports unused files, exports and dependencies; report-only until F-09 clears its findings.
- **Out of scope:** naming conventions for files; spell checking (dropped after a spike).

### F-13 Database on Drizzle

- **Problem:** 112 queries in `apps/api` return untyped rows; the schema lives in 19 hand-written SQL migrations and nothing checks that code and schema agree. The user wants migrations generated from the schema ([D7](decisions/database-access.md)).
- **Acceptance:**
  - `packages/database` becomes the `@crm/database` workspace: the Drizzle schema in TypeScript, one file per area; the client factory (`pg` pool; connection string from configuration); `drizzle.config.ts`.
  - **Baseline:** the schema is introspected (`drizzle-kit pull`) from a database migrated with today's files and cleaned into the module files, with every CHECK constraint, partial index and default kept; `drizzle-kit generate` writes migration `0000`; the 19 SQL files and `apps/api/scripts/migrar.ts` are removed. **Local databases are re-created once** (say so in the delivery note).
  - A test proves the baseline matches the old schema: a database migrated with the old files and one migrated with `0000` have the same tables, columns, constraints and indexes (catalog comparison), run once before the old files are deleted.
  - Commands: `bun run db:generate` (new migration from schema changes), `bun run db:migrate` (apply), used by the test stack, the seed, CI and the deploy job. CI fails when `drizzle-kit generate` would produce a migration that is not committed.
  - Existing queries keep working on `pg` while F-14 moves them to Drizzle; the stack, integration and e2e suites stay green.
- **Out of scope:** rewriting queries (F-14); changing the schema's shape.
- **Risks / questions:** CHECK constraints and partial indexes that `drizzle-kit pull` does not express go into a custom migration, reviewed line by line; advisory locks stay as `sql` calls.

### F-14 Domain package

- **Problem:** business rules and SQL are spread over 18 controllers and 34 services in `apps/api`, tied to Express `Request`/`Response`.
- **Acceptance:**
  - `packages/domain` (`@crm/domain`) with one folder per module: imóveis, fotos e documentos do imóvel, contatos, contratos, arquivo, solicitações, vitrine, portais (Grupo OLX), usuários e sessão, configuração. Each exposes plain functions (`(db, usuario, entrada) => resultado`) and keeps its queries in a repository file on Drizzle.
  - No `express`, `next` or `react` imports in the package (lint), and only repositories import the Drizzle client (lint). Domain errors carry a status and a pt-BR message; the HTTP layer maps them.
  - Express controllers become thin adapters over the domain while F-15 runs, so every step stays deployable and tested.
  - `contratos` moves first (largest and most active); each module moves with its unit tests (`git mv`).
  - Scripts (Imobzi import, first admin, geocoding) call the domain instead of SQL of their own.
- **Out of scope:** new behavior; the HTTP layer (F-15).

### F-15 API into Next.js route handlers

- **Problem:** two processes, a catch-all proxy with an allowlist, a cookie-to-bearer swap, and server components calling the API over HTTP ([D6](decisions/architecture.md)).
- **Acceptance:**
  - Module by module, `apps/web/app/api/**/route.ts` handlers call the domain, keeping today's URLs, methods, status codes and bodies; the catch-all proxy forwards only what has not moved. The stack suite (already driving `/api/*` through the panel) passes unchanged at each step; the route coverage check keeps every route tested.
  - Public routes move too: `/publico/*` and the photo route of the site, the Grupo OLX feed (`/integracoes/grupo-olx.xml`), health and cron routes.
  - Server components call the domain directly (`lib/api-server.ts` stops fetching over HTTP); the session is read from the cookie in the app; `proxy.ts` redirects anonymous visitors on panel routes (from F-11).
  - Uploads read `request.arrayBuffer()` with today's size limits and magic-byte checks; downloads stream with the same headers (`Content-Disposition`, the download CSP `sandbox`).
  - When the proxy forwards nothing: `apps/api`, the proxy, `lib/rotas-api.ts`, the API Dockerfile and the second dev server are removed; the test stack boots only Next; `AGENTS.md` files describe the new layout.
- **Out of scope:** Server Actions for mutations (route handlers keep the JSON API reusable); new endpoints.
- **Risks / questions:** the login rate limit and the client IP move to the platform's forwarded header (F-03); the `deletion-requests` e2e race noted in M1-06 may surface differently.

### F-16 Cloud deployments per branch

Re-scoped on 2026-11-23 ([hosting](decisions/hosting.md)): from one review preview after F-15 to a deployment for every pull request and for `dev`, now, with the API and the panel as two Vercel projects.

- **Problem:** changes can only be tried on a laptop; Hermano cannot see work in progress.
- **Acceptance:**
  - `.github/workflows/preview.yml`: a pull request into `dev` gets a Neon branch `preview/<branch>` from `dev`, migrations, the API and the panel on Vercel, and a stable host `https://<prefix>-<branch>.vercel.app`; a push to `dev` does the same for staging on the Neon branch `dev`; closing the pull request deletes the Neon branch and the host. Names come from a tested function (`tools/ci/src/preview-names.ts`); the workflow shape is asserted in `tools/ci`.
  - Both apps have a `vercel.json` (Bun runtime, region `gru1`, Git deployments off). The panel sends the API project's protection bypass secret on every API call; every Vercel deployment answers `X-Robots-Tag: noindex`.
  - `deploy/RUNBOOK.md` (pt-BR) lists the accounts, secrets and variables, the first administrator, logs, rollback and the known gaps.
- **Out of scope:** production, custom domain, backups (F-05, F-06); the data import (F-17).
- **User actions:** Vercel and Neon accounts, the two Vercel projects, the Neon branch `dev`, an SMTP sandbox, the GitHub secrets and variables (`deploy/RUNBOOK.md`, section 1).

### F-17 Anonymized Imobzi data in the cloud

- **Problem:** the cloud deployments need the agency's real catalog to be useful, but no cloud environment may hold real people's data before production ([hosting](decisions/hosting.md)).
- **Source (2026-11-27):** Hermano's copy of 2026-11-26 (a pg_dump 18 of his CRM database, our schema at migration 0010 plus the tables of his `Cadastro` branch, and 1,092 photo files). He froze it: it also feeds the production import (M1-07). Imobzi's API answers 401 since 2026-11-24.
- **Acceptance (revised 2026-11-27, `apps/api/scripts/copia-local/`, runbook 2.1):**
  - The copy is restored twice on the developer's machine (raw and copy); every script refuses a database that is not local.
  - `preparar` drops the `cadastro_*` tables and the contact photos stored in the database (real people, and migration 0014 refuses them), then runs our migrations.
  - `anonimizar` runs in one transaction with triggers off, so history, dates and retention do not change. Contacts (name, CPF/CNPJ, RG, phones, e-mail, spouse, bank data), agreement parties (a party that is a contact, by id, document or name, gets that contact's fake), owners in mapped areas, key holders and Hermano's users (`Usuário importado N`, inactive) become stable fakes keyed by record id. Other texts are covered (documents, phones, e-mails, known full names). Properties stay real, including full address, titles, texts, links, photos and the map point (user decision, 2026-11-24); people's home addresses stay (2026-11-27). Contact search keys are rebuilt.
  - `verificar` collects every CPF, CNPJ, phone, e-mail and multi-word person name of the raw copy and scans every row of every table of the anonymized one; it writes the dump only when none survives. Logs show counts only.
  - `carregar` replaces the Neon branch `dev` with the dump in one transaction (direct connection, PostgreSQL 16 or later, refused when the target has contacts with real e-mails) and keeps the team's accounts that were there.
  - Photos stay links to Imobzi; copying the 1,092 local files to storage is F-02c.
- **Out of scope:** the production import (once, into the empty production database, D2); the `Cadastro` feature, reviewed separately.
- **User actions:** run steps 2.1 of the runbook on the real copy; the agent checks the result with read-only queries.
