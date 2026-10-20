# QA

Tests prove behavior; this folder is for **looking** at the product: copy, layout, clarity, phone use. Two kinds of pass use it.

| File | Who | When |
| --- | --- | --- |
| [checklist.md](checklist.md) (pt-BR) | A person | Before a release or an acceptance. |
| `AAAA-MM-DD-<assunto>.md` (pt-BR) | An agent, with the Playwright MCP | Before a product review, after a change to a screen, or when asked. Example: [2026-10-15-pre-review.md](2026-10-15-pre-review.md). |

## Visual pass with an agent

The repository's `.mcp.json` registers `playwright` (open pages, click, fill, screenshot, accessibility snapshot) and `next-devtools` (dev-server errors and routes). Claude Code and Codex can both use them.

1. **Environment.** `bun run db:up`, then `bun run build` once and `bun run test:ambiente`. It serves the built panel with seeded data at <http://localhost:3201> (in an agent worktree, at the port it prints) and erases everything on Ctrl+C. Run it in the background and wait for "Ambiente de teste pronto".
2. **Accounts.** `<perfil>@teste.example` with the password `Senha-visual-123`, for `administrador`, `gerente`, `corretor`, `financeiro` and `marketing` (`packages/testing/src/accounts.ts`). Mail goes to Mailpit at <http://localhost:8025>.
3. **What to check on each screen**, for each profile that can open it, at 1280×800 and 390×844 (`browser_resize`):
   - HTTP status and redirects, console errors (`browser_console_messages`), failed requests (`browser_network_requests`).
   - Text that is cut, wrapped inside a number or overlapping; empty values taking space; labels that say the wrong thing.
   - Whether a click shows its result where the person is looking (scroll position, panels off screen).
   - Profiles without permission land on the list with the notice, never on an error page.
4. **Do not write data** that the e2e specs already cover unless the pass is about that flow; the environment is shared by the session.
5. **Write the findings** in a new `docs/qa/AAAA-MM-DD-<assunto>.md` in pt-BR, with the format of the 2026-10-15 file: what was checked, a table (screen, profile, what happens, class: `corrigir antes`, `M2`, `perguntar`), and what was not covered. Screenshots stay local (`.playwright-mcp/` is ignored by git). Defects become slices in [docs/plan](../plan/README.md); questions go to the user.

For a single change during development, the dev servers are enough: see "Seeing the running app" in `apps/web/AGENTS.md`.
