# QA

Tests prove behavior; this folder is for **looking** at the product: copy, layout, clarity, phone use. Two kinds of pass use it.

| File | Who | When |
| --- | --- | --- |
| [checklist.md](checklist.md) (pt-BR) | A person | Before a release or an acceptance. |
| `AAAA-MM-DD-<assunto>.md` (pt-BR) | An agent, with the Playwright MCP | Before a product review, after a change to a screen, or when asked. Example: [2026-10-15-pre-review.md](2026-10-15-pre-review.md). |

## Visual pass with an agent

The repository's `.mcp.json` registers `playwright` (open pages, click, fill, screenshot, accessibility snapshot) and `next-devtools` (dev-server errors and routes). Claude Code and Codex can both use them.

1. **Environment.** `bun run db:up`, then `bun run build` once and `bun run test:ambiente`. It serves the built panel with seeded data at <http://localhost:3201> and erases everything on Ctrl+C. Run it in the background and wait for "Ambiente de teste pronto".
2. **Accounts.** `<perfil>@teste.example` with the password `Senha-visual-123`, for `administrador`, `gerente`, `corretor`, `financeiro` and `marketing` (`packages/testing/src/accounts.ts`). Mail goes to Mailpit at <http://localhost:8025>.
3. **What to check on each screen**, for each profile that can open it, at 1280×800 and 390×844 (`browser_resize`):
   - HTTP status and redirects, console errors (`browser_console_messages`), failed requests (`browser_network_requests`).
   - Text that is cut, wrapped inside a number or overlapping; empty values taking space; labels that say the wrong thing.
   - Whether a click shows its result where the person is looking (scroll position, panels off screen).
   - Profiles without permission land on the list with the notice, never on an error page.
4. **Do not write data** that the e2e specs already cover unless the pass is about that flow; the environment is shared by the session.
5. **Write the findings** in a new `docs/qa/AAAA-MM-DD-<assunto>.md` in pt-BR, with the format of the 2026-10-15 file: what was checked, a table (screen, profile, what happens, class: `corrigir antes`, `M2`, `perguntar`), and what was not covered. Screenshots stay local (`.playwright-mcp/` is ignored by git). Defects become slices in [docs/plan](../plan/README.md); questions go to the user.

For a single change during development, the dev servers are enough: see "Seeing the running app" in `apps/web/AGENTS.md`.

## Loading check

`e2e/support/gravador-visual.ts` opens pages with every response slowed by the same amount and records each frame. Three rules (`packages/testing/src/vigia-visual.ts`) decide what is a defect: content that appeared does not vanish and come back, the layout does not jump (shift under 0.1), and a dark page never shows a large light area.

- **On every PR:** `e2e/specs/carregamento-visual.spec.ts`, the menu pages at 1280 px in the dark theme.
- **Every night:** `e2e/noturnas/`, every page of the panel and the site at 1280 and 390 px, in both themes (the site only has the light one). The pages are read from `apps/web/app`, so a new page is included by itself; one with an id in its route needs a record in `registros`. Run it with `E2E_NOTURNO=1 bun run test:e2e -- --project='noturno-*'`.
- **A defect that has to wait** goes in `e2e/support/excecoes-visuais.ts` with its issue. The check also fails when a listed defect stops happening: remove the line in the PR that fixes it.
- **Not covered:** the real Google map (the specs use a local stand-in) and defects that stay on screen after loading, such as misaligned fields.

A failed night opens the issue "Nightly checks are failing", with a comment for each new failure; it closes by itself after a night that passes (`tools/ci/src/nightly-alert.ts`).

## Roteiros: screenshots and GIFs for PRs

A PR that changes what people see carries visuals (see AGENTS.md, "Visuals"). They come from **roteiros**: scripted user flows in `e2e/roteiros/<nome>.roteiro.ts`, written like an e2e spec (same fixtures: seeded stack per worker, `entrar`, the API for setup) but run by the Playwright projects `midia` (1280×800) and `midia-celular` (390×844), which record video at a readable pace. The default projects and CI never run them (the projects exist only with `MIDIA=1`). Captures come only from the seeded stack, never from production.

```bash
bun run db:up                                   # once
bun run midia [roteiro...]                      # build, record, convert; e.g. bun run midia novidades
bun run midia:publicar -- --pr 136              # or --fluxo <nome>; add --etapa antes|depois for a PR
```

- A roteiro calls `capturar(page, "nome do passo")` (from `e2e/roteiros/apoio.ts`) for each screenshot; the video becomes a GIF (10 fps, 960 px wide on desktop). Output in `e2e/midia-saida/` (ignored by git): `<roteiro>-<largura>.gif` and `<roteiro>-<passo>-<largura>.png`. Needs `ffmpeg` and `ffprobe`. `--sem-build` skips the build.
- A GIF over 8 MB or 15 s prints a warning: shorten the roteiro.
- `midia:publicar` copies the folder to `pr/<n>/` (or `pr/<n>/antes|depois/`, or `fluxos/<nome>/`) on the orphan branch `midia`, creating it when absent, commits, pushes `origin midia` and prints the Markdown (table 1280 | 390, then the GIF) to paste in the PR. It uses a temporary `git worktree`, so your checkout is untouched. Only png and gif, under 40 MB.
- Before and after: run `bun run midia` on `dev`, publish with `--etapa antes`; switch to the branch, run again, publish with `--etapa depois`.
- The links are `https://github.com/<dono>/<repo>/blob/midia/<caminho>?raw=true`; they render inline for people with access to the (private) repository.
