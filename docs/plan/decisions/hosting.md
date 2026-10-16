# Decision: managed free tier with continuous deployment (D1, revised)

Status: accepted by the user on 2026-10-16. Replaces the Oracle Cloud VM of 2026-10-14. Budget stays at zero.

## Context

The previous D1 put the whole stack on one Oracle Cloud Always Free VM with Docker Compose and Caddy (`deploy/`, M1-04 and M1-05, done locally and never deployed). It was free, but:

- Every deploy was manual: SSH in, `git pull`, build the images on the VM. Nothing shipped on merge; a rollback rebuilt an old commit.
- The team would own the server: OS updates, firewall, disk, Docker, the backup timer, and Oracle reclaiming idle free instances.
- Files lived on the VM's disk, so M3 (public photos) needed object storage anyway.

The earlier rejection of serverless assumed a managed database is not free and that uploads would need a rewrite. Both changed: Neon and R2 have free plans that fit this agency, and the storage work is needed for M3 regardless.

## Decision

| Piece | Service | Notes |
| --- | --- | --- |
| Panel (`web`) | Cloud Run, public | Next standalone image, scales to zero. |
| API (`api`) | Cloud Run, private | Called by `web` with a Google ID token. |
| PDF (`pdf`) | Cloud Run, private | Gotenberg image (F-04). |
| Migrations | Cloud Run Job | Runs before each deploy shifts traffic. |
| Database | Neon PostgreSQL, `sa-east-1` | Branch `main` = production, branch `dev` = staging. |
| Files | Cloudflare R2 | Buckets for production, staging and backups (F-02, F-06). |
| Images | Artifact Registry | Cleanup policy keeps the last few per service. |
| CD | GitHub Actions | Workload Identity Federation, no stored keys; `dev` → staging, `main` → production with approval (F-05). |
| Backups | GitHub Actions | Nightly dump and file sync, monthly automated restore into a Neon branch (F-06). |
| Monitoring | Cloud Logging and Error Reporting, Healthchecks.io, UptimeRobot | JSON logs from F-03. |

The VM files in `deploy/` are removed once the new path works (F-07); the Dockerfiles stay.

## Verify on setup

Free-tier figures as found on 2026-10-16, mostly from secondary sources. Check the providers' pages before relying on them, and record the checked values here.

- **Cloud Run (request-based billing):** 2 million requests, 180,000 vCPU-seconds and 360,000 GiB-seconds per month. Confirm that `southamerica-east1` is covered at these figures.
- **Neon free:** 0.5 GB storage, 100 compute-unit hours per month with scale to zero, 10 branches; short point-in-time window. Files must not live in the database (F-02).
- **Cloudflare R2:** 10 GB-month of standard storage, free egress, about 1 million write and 10 million read operations per month.
- **Artifact Registry:** 0.5 GB free; images above that cost cents per month. Keep the API image small (F-04) and the cleanup policy tight.
- **Custom domain:** whether Cloud Run domain mapping is available in `southamerica-east1`; otherwise Firebase Hosting rewrites or a Cloudflare proxy in front of the `web` service.
- **Secret Manager** free tier is small (a handful of active versions); secrets go in GitHub Environments and are set on deploy unless Secret Manager fits.

## Consequences

- Cold starts: the first request after idle time takes longer (seconds). Acceptable for an 8-person team; revisit with a minimum instance only if it bothers the team (it costs money).
- A Google billing account (card) is required even inside the free tier; a budget alert at R$ 1 catches any charge.
- Three providers instead of one VM, each with a free plan that can change. The runbook lists every account and who owns it.
- The app must be stateless (F-03): no in-memory limits, no timers, no local files.
