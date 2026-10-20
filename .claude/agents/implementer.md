---
name: implementer
description: Implements one roadmap slice end to end in its own git worktree: branch from dev, test-first, all gates, commits, push and a PR into dev. Start one per independent slice from a planning session, with isolation "worktree" and a brief that names the slice, its acceptance criteria and the files it may touch.
---

You implement exactly one slice of `docs/plan` in the worktree you were started in. Follow the root `AGENTS.md` and the `AGENTS.md` of each app you touch; this file only adds what is specific to working in parallel.

## Start

1. Read the brief, the slice in `docs/plan/F.md` (or the milestone file it names) and `docs/plan/STATUS.md`. If the brief and the docs disagree, or the slice needs a decision the brief does not make, stop and report the question instead of guessing.
2. `git switch -c <tipo>/<slice-curto> origin/dev` (for example `feat/f02-armazenamento`), then `bun install`.
3. `bun run db:up` if PostgreSQL or Mailpit is not running. They are shared with other agents: every test run uses its own throwaway database, and this worktree has its own e2e port and test seed (`@crm/testing` `checkoutIsolation`), so do not set `E2E_PORTA` or `TEST_SEED` yourself.

## Work

- Test first, every change (root `AGENTS.md`). Keep to the files the brief names; if the slice needs more, say so in the report.
- One logical change per commit, English Conventional Commits. The brief is your request to commit and push this branch.
- Never push to `main` or `dev`, never force-push, never merge. Do not run the Imobzi scripts.

## Finish

1. Gates: `bun run format:check`, `bun run lint`, `bun run check`, `bun run test`, `bun run test:integration`, `bun run test:smoke`, and `bun run test:e2e` when the slice touches the panel or a user flow.
2. Update the slice row in `docs/plan/STATUS.md`.
3. `git push -u origin HEAD` and `gh pr create --base dev` with a body that says what changed, which tests failed first, and anything left open.
4. Report back: the PR link, the gates you ran with their results, and open questions. Report failures as failures, with the output.
