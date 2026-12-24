# Decision: releases and versions below 1.0.0 (D8)

Status: on 2026-11-24 the user asked for versions below 1.0.0 and for the release flow of the `translate-react` repository, adapted here.

- One version for the whole project, in the root `package.json`. Workspaces are private and have none.
- **The version stays below 1.0.0** until the user decides the system is ready. `release:prepare` has no major increment, and the unit tests and the release workflow refuse 1.0.0 or later. `minor` is for new features or breaking changes, `patch` for fixes.
- `CHANGELOG.md` follows Keep a Changelog. Add what people notice under `## [Unreleased]` in the pull request that changes it. Never write a version heading by hand.
- `NOVIDADES.md` is the same list for the agency's users: pt-BR, plain language, one `- ` line per change they notice (no technical terms), under `## [Unreleased]` in the same pull request. `release:prepare` dates it like the changelog and refuses an empty section: every version tells users something. When nothing visible changed, say what they feel in their terms ("O CRM volta ao ar em poucos segundos depois de cada atualização", "Correções que deixam o envio de fotos mais estável"); only a release of pure tooling gets a plain "Correções e melhorias internas." The panel reads it at build time: the version shows in the side menu and opens `/novidades`, and each browser sees a one-time notice after a deploy.
  - Each version groups its lines under `### Painel` and `### Site`, the only two groups; an empty one is left out. A change to both is written under both, with the same text, and shows once. A line that fits neither goes under Painel, and so does the public ficha cadastral opened from a link, which is part of Cadastro. Site is the public showcase. `/novidades` filters by these groups.
  - A line may use `` `code` `` (versions and literal values), `**bold**` (panel names) and `[text](/rota)` (pages of the CRM only). Everything else, raw HTML and external links included, shows as written.
- A release deploys nothing: production hosting is undecided ([hosting.md](hosting.md)).

## How to release

1. On a branch from `dev`: `bun run release:prepare minor` (or `patch`). It bumps the version and dates the Unreleased section of `CHANGELOG.md` and `NOVIDADES.md`. Name the branch `release/X.Y.Z` and merge it into `dev`. When those three files are all it changes, CI skips the browser and stack tests (`tools/ci/src/release-diff.ts`); the next step runs them on the same code.
2. Open the `dev` → `main` pull request titled `release X.Y.Z`. CI fails if the version has no dated section, entries or link in the changelog, or no dated section in `NOVIDADES.md`, or any released version there without lines. This pull request always runs every check: it is the last full run before production, and nothing repeats on the push to `main`.
3. Merge it with a merge commit. `.github/workflows/release.yml` tags the merge as `vX.Y.Z` and publishes the section as a GitHub Release. A merge that does not change the version publishes nothing.

## Runtime and framework upgrades

Decided on 2026-12-23. A pull request that changes the Bun version (`.bun-version`), or the major or minor version of Next.js, React or PostgreSQL, carries a before/after table from `bun run bench`. Other dependency updates don't.

`bun run bench` (`tools/ci/src/cli/bench.ts`) builds the panel and starts the seeded test stack with the Bun that runs it. It then measures the build, the start until the panel answers, the memory of the stack's processes before and after load, and the p50/p95 of sequential requests to a few routes signed in as the administrator. It needs Linux and `bun run db:up`, and it runs locally only, because shared CI runners vary too much between runs. Run it three times on each side and compare the medians:

```bash
<old bun> tools/ci/src/cli/bench.ts medir --rodadas 3 --saida antes.json
bun tools/ci/src/cli/bench.ts medir --rodadas 3 --saida depois.json
bun tools/ci/src/cli/bench.ts comparar antes.json depois.json   # Markdown table for the PR
```

For a Bun upgrade, the old binary comes from `npm install --prefix <dir> bun@<old version>`. For a framework upgrade, run the same Bun on both branches. Name the machine in the pull request.
