# Decision: `dev` integrates, `main` is protected (D5)

Status: accepted by the user on 2026-10-16. Not enforced yet: rulesets on a private repository need a paid GitHub plan; the repository moves to a `garcia` organization on GitHub Team first (roadmap, Known external follow-ups).

## Context

Until now agents and the user worked on `dev` and merged into `main` through PRs, while Hermano also pushed straight to `main`. The direct push of 2026-10-16 (5afd8a6) carried generated files and uploads and turned CI red on `main`; it had to be cleaned during the merge into `dev`.

## Decision

- **`dev`** is the integration branch. Everyone, Hermano included, branches from `dev` (`feat/...`, `fix/...`) and opens a PR into `dev`. CI must be green to merge.
- **`main`** is the release branch. It only takes PRs from `dev`, with CI green; no direct pushes, no force pushes.
- Every pull request into `dev` gets a cloud preview, and every push to `dev` updates staging (F-16, [hosting.md](hosting.md)). How `main` deploys to production is decided with the production host.

## Repository settings (an organization owner)

For `main` and `dev`, a branch ruleset with: require a pull request before merging; require the status checks `Format, lint, types, unit tests, build`, `Stack, in-process and smoke tests` and `Browser tests (Playwright)` (and `Test-first guard` on PRs); block force pushes and deletion. Keep the settings in sync with this file.
