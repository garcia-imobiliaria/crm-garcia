# Decision: releases and versions below 1.0.0 (D8)

Status: on 2026-11-24 the user asked for versions below 1.0.0 and for the release flow of the `translate-react` repository, adapted here.

- One version for the whole project, in the root `package.json`. Workspaces are private and have none.
- **The version stays below 1.0.0** until the user decides the system is ready. `release:prepare` has no major increment, and the unit tests and the release workflow refuse 1.0.0 or later. `minor` is for new features or breaking changes, `patch` for fixes.
- `CHANGELOG.md` follows Keep a Changelog. Add what people notice under `## [Unreleased]` in the pull request that changes it. Never write a version heading by hand.
- `NOVIDADES.md` is the same list for the agency's users: pt-BR, plain language, one `- ` line per change they notice (no technical terms, no subsections), under `## [Unreleased]` in the same pull request. `release:prepare` dates it like the changelog; a release with nothing to tell leaves its section empty. The panel reads it at build time: the version shows at the bottom of the side menu and opens `/novidades`, and a version with at least one line shows each browser a one-time notice after a deploy.
- A release deploys nothing: production hosting is undecided ([hosting.md](hosting.md)).

## How to release

1. On a branch from `dev`: `bun run release:prepare minor` (or `patch`). It bumps the version and dates the Unreleased section of `CHANGELOG.md` and `NOVIDADES.md`. Merge it into `dev`.
2. Open the `dev` → `main` pull request titled `release X.Y.Z`. CI fails if the version has no dated section, entries or link in the changelog, or no dated section in `NOVIDADES.md`.
3. Merge it with a merge commit. `.github/workflows/release.yml` tags the merge as `vX.Y.Z` and publishes the section as a GitHub Release. A merge that does not change the version publishes nothing.
