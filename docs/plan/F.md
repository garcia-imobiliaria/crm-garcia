# F — Foundation

Opened on 2026-10-16, after the review of the project state ([README](README.md#milestones)). Goal: the CRM deploys itself from GitHub to a managed free tier, keeps no state on a single machine, and has the structure agents and people can extend without the drift seen so far. It runs **before** the deploy resumes and alongside the product review (M1-10, M1-11).

Decisions: [hosting](decisions/hosting.md) (D1 revised) and [branches](decisions/branches.md) (D5). Work on a slice as [M1.md](M1.md#working-on-a-slice) describes.

Order: F-01 first. F-02, F-03 and F-04 touch different code and can run in parallel. F-05 needs F-02 to F-04. F-06 needs F-05. F-07 closes the deploy track. F-08 to F-11 interleave with the rest; F-08 and F-11 also apply to every later slice as the touched code allows.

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

- **Problem:** photos are on the API's disk (`services/arquivosLocais.ts`) and contact documents, contact photos, cadastro documents and contract files are `BYTEA` in PostgreSQL. A managed host has no durable disk, and Neon's free plan holds 0.5 GB, which files would fill.
- **Acceptance:**
  - One module (`armazenamento`) with `salvar`, `ler`, `remover` and two drivers chosen by configuration: local disk (development and tests) and S3-compatible (Cloudflare R2) through **Bun's built-in `S3Client`** (no new package).
  - Every file kind uses it; the `BYTEA` columns become object keys plus metadata (size, MIME, checksum). The schema changes directly (free before go-live, [decision](decisions/pre-go-live-schema.md)); the seed and builders follow.
  - Reads stay authorized by the API as today (no public bucket in M1). Size limits, magic-byte checks and the DOCX safety checks are unchanged.
  - The root `docker-compose.yml` gains MinIO so the S3 driver runs locally; one integration test runs the S3 driver against it, the rest of the suite uses the disk driver.
  - Configuration refuses to boot in production without the S3 driver.
- **Out of scope:** public photo URLs and image variants (M3), copying Imobzi photos (M2).
- **Risks / questions:** document retention (45 days) now deletes objects too; the deletion runs after the database transaction commits.

### F-03 Stateless runtime

- **Problem:** the API assumes one long-lived process: the login limiter is a `Map` (`middlewares/limitarLogin.ts`), document retention is a `setInterval` (`services/retencaoDocumentosContatos.ts`), `/health` does not touch the database, and logs are bare `console.*` without request IDs or stacks. Cloud Run scales to zero, may run more than one instance and throttles CPU between requests.
- **Acceptance:**
  - Rate limits live in PostgreSQL (one table, atomic upsert) and cover login, password reset and the other public `POST`s. The existing limiter tests keep their assertions.
  - Retention runs through an authenticated internal endpoint called on a schedule (Cloud Scheduler or a GitHub Actions cron), keeping its advisory lock.
  - `/health` (process) and `/health/pronto` (database reachable, migrations current).
  - One JSON line per request and per error on stdout, with request ID (`X-Request-Id` accepted or generated), route, status, duration and, on errors, the stack. No new dependency unless the platform API falls short.
  - The API finishes in-flight requests on `SIGTERM`.
- **Out of scope:** tracing, metrics dashboards.

### F-04 PDF conversion as a service

- **Problem:** LibreOffice inside the API image makes it 801 MB (273 MB without), ties PDF conversion to the API's memory, and CI installs LibreOffice with apt on every integration run.
- **Acceptance:**
  - A Gotenberg container (LibreOffice behind HTTP) implements the existing `Conversor` seam in `services/conversaoPdf.ts`; the local `soffice` converter stays for development without containers.
  - The API image drops LibreOffice. CI runs the real-conversion integration test against a Gotenberg service container.
  - The fonts embedded in the models still render (the existing `contratosPdfLibreOffice` checks pass against Gotenberg).
- **Out of scope:** changing the models; caching PDFs across instances.
- **Risks / questions:** cold start of the PDF service adds seconds to the first conversion after idle time.

### F-05 Continuous deployment to the managed stack

- **Problem:** the only deploy path is SSH into a VM and build there (`deploy/RUNBOOK.md`). Nothing ships on merge, and a rollback means rebuilding an old commit.
- **Acceptance:**
  - `deploy.yml`: on push to `dev` deploy **staging**, on push to `main` deploy **production** (GitHub Environment with the user as required reviewer).
  - Steps: build the images once per commit SHA, push to Artifact Registry (cleanup policy keeps the last few), run migrations as a Cloud Run Job, deploy `pdf`, `api` and `web`, smoke-test the new revision, then shift traffic. Rollback is moving traffic to the previous revision (written in the runbook).
  - GitHub authenticates to Google with Workload Identity Federation (no stored keys). Secrets live in GitHub Environments.
  - Only `web` is public; `api` and `pdf` require Google ID tokens (fetched from the metadata server, no client library).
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
- **Acceptance:** `deploy/compose.yml`, `Caddyfile`, the systemd units and the VM backup scripts are removed; the Dockerfiles stay; `deploy/RUNBOOK.md` is rewritten in pt-BR for the managed stack (first setup, deploy, rollback, logs, first admin, restore). M1-04 and M1-05 are marked superseded in STATUS. `docs/GITHUB.md` describes the deploy.

### F-08 API modules

- **Problem:** 15 of 18 controllers run SQL (154 `.query(` calls); services hold only about 28; one router (`routes/imovelRoutes.ts`) wires every domain. `AGENTS.md` says controllers parse, services hold rules and SQL stays parameterized, but nothing enforces where SQL lives, so each slice adds to the drift.
- **Acceptance:**
  - Layout `apps/api/src/modulos/<dominio>/` with `rotas.ts`, `controller.ts`, `servico.ts`, `repositorio.ts` (SQL only there); shared code stays in `src/` (`db`, `middlewares`, `configuracao`).
  - ESLint `no-restricted-imports` forbids `db/pool` outside repositories and scripts. Files not yet moved are listed in the config as a ratchet that only shrinks; a `tools/ci` test fails if the list grows.
  - `contratos` moves first (`git mv`, then split), since it is the most active area; other domains move when a slice touches them.
  - `apps/api/AGENTS.md` describes the layout and how to add an endpoint.
- **Out of scope:** a query builder (Kysely stays Parked); changing behavior while moving.

### F-09 Monorepo hygiene

- **Problem:** `packages/database` is only SQL and `apps/api/scripts/migrar.ts` reaches it with `../../../`; six workspaces have independent `tsconfig`s with different module settings; six ESLint configs repeat each other; versions drift (`@types/nodemailer` 8 against `nodemailer` 10, two ESLint ranges, `eslint-config-next` behind `next`); `engines` says Bun `>=1.3` while `.bun-version` pins 1.4.3.
- **Acceptance:**
  - `@crm/database` workspace owns the migrations and the runner (`bun run --filter @crm/database migrate`); the API image and tests call it.
  - `tsconfig.base.json` with the shared strict options; each workspace extends it and keeps only what differs.
  - One shared ESLint base next to `eslint.jsdoc.mjs`; workspace configs keep only their differences.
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

