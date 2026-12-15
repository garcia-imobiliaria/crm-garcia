# Decision: cloud deployments for every branch, production on one VPS (D1, revised)

Status: accepted by the user on 2026-11-23. Revises the D1 of 2026-10-16 and 2026-10-17 (Cloud Run as staging and production), which stays below as the parked production plan. Budget stays at zero.

## Revision of 2026-12-15: production on one VPS

Chosen by the user on 2026-12-15, with the site down since the Imobzi contract lapsed.

- **Host:** one VPS (Hostinger KVM 1, Brazil: 1 vCPU, 4 GB, 50 GB NVMe) running the whole stack with Docker: PostgreSQL 16, the API with `ARMAZENAMENTO=disco`, the panel and the public site, and Caddy for HTTPS on `crm.garciaimoveis.com.br` and `garciaimoveis.com.br`. This brings back the M1-04 stack and the M1-05 backups that F-07 retired. Runbook: [`deploy/PRODUCAO.md`](../../../deploy/PRODUCAO.md).
- **Deploys:** `.github/workflows/deploy.yml` builds the images on each push to `main`, pushes them to GHCR with the commit as tag, and updates the server over SSH. A rollback reruns it with an earlier commit and builds nothing.
- **Why not the alternatives:** Vercel Pro was ruled out by the user; Hobby is non-commercial. Neon's free plan has no SLA and suspends compute at its limits, and the earlier choice of Neon was only for its free tier. Fly.io is closing its São Paulo region and Railway has none. Cloud Run's free tier fits but leaves PostgreSQL and files to other services; the Google Cloud credit is a 90-day trial.
- **Trade-offs:** one machine is a single point of failure; the nightly backups to the agency's Drive and the tested restore are the recovery path. Server upkeep (security updates, disk) is ours. Previews and staging stay on Vercel and Neon.

## Revision of 2026-11-23: Vercel and Neon for previews and staging

### Context

The team wants to try every change in the cloud instead of on a laptop, before the slices the Cloud Run plan waits on (F-02 to F-04, F-15) are done. The Oracle VM path (`deploy/compose.yml`, Caddy, systemd backups) had never been deployed and was retired (F-07). Hermano and the user also want the app to hold the agency's real catalog while it is being built, not only seeded data.

### Decision

- **Platform for development:** Vercel Hobby (the user's personal account) for the app, Neon free for PostgreSQL. Functions run in `gru1` (São Paulo), next to Neon `sa-east-1`. Production hosting is decided before go-live (see the revision of 2026-12-15); Hobby is non-commercial, so production does not stay there.
- **Deployments:** every pull request into `dev` gets a preview with its own Neon branch `preview/<branch>`, created from the Neon branch `dev`; every push to `dev` updates staging. Closing the pull request deletes its Neon branch.
- **Driver:** a GitHub Actions workflow (`.github/workflows/preview.yml`) with the Vercel CLI and Neon's actions, not Vercel's Git integration nor the Neon Vercel integration. The Neon integration connects one Neon project to one Vercel project and always branches from Neon's default branch; the API and the panel are still two Vercel projects (until F-15) and previews must start from the anonymized `dev` branch.
- **Order per push:** Neon branch, migrations (direct connection), API deployment, panel deployment pointing at that exact API URL, panel aliased to a stable host `https://<prefix>-<branch>.vercel.app` (`https://<prefix>-staging.vercel.app` for `dev`).
- **Data:** real Imobzi data, **anonymized** (F-17). The data comes from Hermano's local copy (Imobzi's API no longer answers since 2026-11-24). It is restored, upgraded and anonymized on the developer's machine; people's data (names, CPF/CNPJ, RG, phones, emails, bank data) becomes stable fakes, and only a dump in which no real CPF, CNPJ, phone, email or full name of the raw copy survives replaces the Neon branch `dev` (revised 2026-11-27: the copy is a CRM database, not Imobzi responses, so the anonymizer works on a local copy instead of in memory; the raw copy still never reaches Neon). Properties stay real, with their full address, texts and photos (links to Imobzi). No raw client data in any cloud environment until production.
- **Access:** the panel is public behind the app's login, with `X-Robots-Tag: noindex` on every Vercel deployment; the API project stays behind Vercel's deployment protection and only the panel reaches it, with the protection bypass secret. Hermano gets his own app user (Hobby allows one shareable link per account, so protection on the panel would lock him out).
- **Email:** a free SMTP sandbox catches the password-reset messages; nothing is delivered.

### Why not the alternatives

- **Raw real data in previews:** the agency is the controller of its clients' data (LGPD), and every preview would copy it; Hobby's terms are for non-commercial use.
- **Vercel Services (one project for the panel and the API):** Beta, and the Neon parent problem remains.
- **F-15 first, then deploy:** weeks without a cloud URL.

### Known gaps until later slices

| Gap | Closed by |
| --- | --- |
| Uploads and photos are written to the function's disk and lost (and Vercel caps request bodies at 4.5 MB). | F-02 (R2) |
| PDF conversion needs LibreOffice, absent on Vercel; contracts download as Word only. | F-04 (Gotenberg) |
| The login limiter is per instance and the contact-document retention timer does not run. | F-03 |
| Two Vercel projects and a bypass secret between them. | F-15 |

## Production (parked, from 2026-10-16 and 2026-10-17)

Status: parked on 2026-11-23 until the production decision. Kept because its reasoning still applies to any managed production host.

### Context

The previous D1 put the whole stack on one Oracle Cloud Always Free VM with Docker Compose and Caddy (`deploy/`, M1-04 and M1-05, done locally and never deployed). It was free, but:

- Every deploy was manual: SSH in, `git pull`, build the images on the VM. Nothing shipped on merge; a rollback rebuilt an old commit.
- The team would own the server: OS updates, firewall, disk, Docker, the backup timer, and Oracle reclaiming idle free instances.
- Files lived on the VM's disk, so M3 (public photos) needed object storage anyway.

The earlier rejection of serverless assumed a managed database is not free and that uploads would need a rewrite. Both changed: Neon and R2 have free plans that fit this agency, and the storage work is needed for M3 regardless.

### Decision

| Piece | Service | Notes |
| --- | --- | --- |
| App (`web`) | Cloud Run, public | One Next.js standalone image (panel, JSON API route handlers, public site, cron routes) on Bun; scales to zero. |
| PDF (`pdf`) | Cloud Run, private | Gotenberg image (F-04), called by the app with a shared secret. |
| Migrations | Cloud Run Job | Runs before each deploy shifts traffic. |
| Database | Neon PostgreSQL, `sa-east-1` | Branch `main` = production, branch `dev` = staging. |
| Files | Cloudflare R2 | Buckets for production, staging and backups (F-02, F-06). |
| Images | Artifact Registry | Cleanup policy keeps the last few per service. |
| CD | GitHub Actions | Workload Identity Federation, no stored keys; `dev` → staging, `main` → production with approval (F-05). |
| Backups | GitHub Actions | Nightly dump and file sync, monthly automated restore into a Neon branch (F-06). |
| Monitoring | Cloud Logging and Error Reporting, Healthchecks.io, UptimeRobot | JSON logs from F-03. |

### Verify on setup

Free-tier figures as found on 2026-10-16, mostly from secondary sources. Check the providers' pages before relying on them, and record the checked values here.

- **Cloud Run (request-based billing):** 2 million requests, 180,000 vCPU-seconds and 360,000 GiB-seconds per month. Confirm that `southamerica-east1` is covered at these figures.
- **Neon free:** 0.5 GB storage, 100 compute-unit hours per month with scale to zero, 10 branches; short point-in-time window. Files must not live in the database (F-02).
- **Cloudflare R2:** 10 GB-month of standard storage, free egress, about 1 million write and 10 million read operations per month.
- **Artifact Registry:** 0.5 GB free; images above that cost cents per month. Keep the app image small (LibreOffice lives in Gotenberg, F-04) and the cleanup policy tight.
- **Custom domain:** whether Cloud Run domain mapping is available in `southamerica-east1`; otherwise Firebase Hosting rewrites or a Cloudflare proxy in front of the `web` service.
- **Secret Manager** free tier is small (a handful of active versions); secrets go in GitHub Environments and are set on deploy unless Secret Manager fits.

### Consequences

- Cold starts: the first request after idle time takes longer (seconds). Acceptable for an 8-person team; revisit with a minimum instance only if it bothers the team (it costs money).
- A Google billing account (card) is required even inside the free tier; a budget alert at R$ 1 catches any charge.
- Three providers instead of one VM, each with a free plan that can change. The runbook lists every account and who owns it.
- The app must be stateless (F-03): no in-memory limits, no timers, no local files.
