# Decision: releases and versions below 1.0.0 (D8)

Status: on 2026-11-24 the user asked for versions below 1.0.0 and for the release flow of the `translate-react` repository, adapted here.

- One version for the whole project, in the root `package.json`. Workspaces are private and have none.
- **The version stays below 1.0.0** until the user decides the system is ready. `release:prepare` has no major increment, and the unit tests and the release workflow refuse 1.0.0 or later. `minor` is for new features or breaking changes, `patch` for fixes.
- `CHANGELOG.md` follows Keep a Changelog. Add what people notice under `## [Unreleased]` in the pull request that changes it. Never write a version heading by hand.
- A release deploys nothing: production hosting is undecided ([hosting.md](hosting.md)).

## How to release

1. On a branch from `dev`: `bun run release:prepare minor` (or `patch`). It bumps the version and dates the Unreleased section. Merge it into `dev`.
2. Open the `dev` → `main` pull request titled `release X.Y.Z`. CI fails if the version has no dated section, entries or link.
3. Merge it with a merge commit. `.github/workflows/release.yml` tags the merge as `vX.Y.Z` and publishes the section as a GitHub Release. A merge that does not change the version publishes nothing.
