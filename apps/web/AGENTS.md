<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Panel structure

Read this before changing a page, a layout or the panel's CSS.

## Routes

- `app/(painel)/` holds every page of the internal panel. Its `layout.tsx` draws the shell once (`CabecalhoPainel`: side menu `MenuPainel` + top bar) inside `<div className="crm-painel">`, so the menu stays mounted across navigations and only the page's `<main>` changes.
- Outside the group, without the menu: `login`, `esqueci-senha`, `redefinir-senha`, `convite`, `site` (public showcase, own layout), `api` (proxy to the Express API), `flags`, and `contratos/[id]/visualizar` (full-screen PDF).
- `app/(painel)/loading.tsx` and `error.tsx` render a `<main>` in the content area. The two catalogs (`EsqueletoCatalogo`) and the property page (`EsqueletoFicha`) have their own outline, each in a route group (`(imoveis)`, `arquivo/(catalogo)`, `imovel/[id]/(pagina)`) so that other pages do not inherit it. Never add `app/loading.tsx`: a boundary at the root replaces the menu together with the page.
- Authorization stays in each page (`exigirPerfil` / `obterUsuario` from `lib/api-server.ts`). The layout does not render again on client navigation, so it must not be the only check.
- After a mutation, `router.refresh()` re-renders the layout too, which is what updates the pending-request count in the menu.

Enforced by `test/estrutura-rotas.test.ts` (`lib/estrutura-rotas.ts`), the `no-restricted-imports` rule in `eslint.config.mjs` (pages and boundaries may not import the shell), and `e2e/specs/navigation.spec.ts` (the menu node survives navigation, the content sits beside it, the count follows an approval).

## Components

- Pages are server components: load data on the server, in parallel (`Promise.all`), and pass it down. Do not fetch in `useEffect` what the page can load.
- Keep client components small and at the leaves: what depends on the URL or local state (like `MenuPainel`, which only reads `usePathname()` to mark the active item) goes in its own `"use client"` component under a server parent.
- Put a `<Suspense>` or a segment `loading.tsx` at the part that waits, as deep as possible; never above the shell.
- A list page shows its heading and filters before its data; `contatos/page.tsx` is the model. In order: `await exigirPerfil(...)` in the page, outside any `<Suspense>`, so nothing of the page is sent to who may not see it; then the heading and the filters (`next/form`, so filtering does not reload the document); then one `<Suspense>` per part that waits, with the query string as its `key` (without it the old rows stay until the new ones arrive). Parts that share a request call one loader wrapped in React's `cache`. The fallback reuses the real elements and classes with `.crm-esqueleto` bars (`EsqueletoContatos`), `aria-hidden` and `inert`, plus one `role="status"` text. Do not put the heading in a `loading.tsx`: it is prefetched and sent before the role is checked.
- To test it, hold the server's request with the `segurarNaApi` fixture (`e2e/fixtures.ts`); `page.route` only sees the browser's requests. See `e2e/specs/contatos-carregamento.spec.ts`.

## Styling

- Panel styles are global `crm-*` classes in `app/globals.css`, plus Tailwind utilities. The side menu is the shadcn `Sidebar` (`app/components/ui/sidebar.tsx`): fixed, 232 px, folding to 4rem icons (Ctrl/⌘+B, kept in the `menu_lateral` cookie that `CabecalhoPainel` reads), and a drawer under 768 px with a 56 px top bar. The page's `<main>` is offset by `.crm-topbar ~ main` (`--largura-menu`; not `+`, because a direct load puts React's `<template>` marker between the bar and a loading `<main>`), so a page renders exactly one `<main>` as the layout's child, with no wrapper around it.
- shadcn components live in `app/components/ui/` (`components.json`; add one with `bunx shadcn@latest add <name>`, then bring it to the repo's lint rules and keep only the parts used). Their colours map to the `tema.css` variables in the `@theme inline` block of `globals.css`; class names join with `juntarClasses` (`lib/utils.ts`).
- Colours come only from `app/tema.css`: each is a variable `--<role>-<light hex>` (roles `fundo`, `texto`, `borda`, `sombra`) set to `light-dark(<light>, <dark>)`. Use them in CSS (`var(--texto-1f2937)`) and in Tailwind (`text-(--texto-1f2937)`), never a raw colour or a Tailwind palette class; a new colour gets both versions there. `test/tema-css.test.ts` enforces this. The panel layout and the sign-in pages carry `data-tema` (`sistema`, `claro`, `escuro`, from the `tema` cookie set by the side menu's Aparência button), which sets the page's `color-scheme`; the public site has no `data-tema` and stays light.
- Densidade (same menu, `densidade` cookie, `data-densidade` on the panel layout only): spacing of lists, tables, cards and page margins is written as `var(--recuo-…, <value>)` or `var(--vao-…, <value>)`, where the value is the Confortável one; `.crm-painel[data-densidade="compacta"]` sets the variables. Forms and touch targets do not use them.
- Check a layout change at desktop (1280 px) and phone (390 px) width.

## Seeing the running app

`.mcp.json` (Claude Code) and `.codex/config.toml` (Codex) register `next-devtools` (dev-server errors, routes, logs) and `playwright` (open pages, click, screenshot, accessibility snapshot). With `bun run db:up`, `bun run db:seed`, `bun run dev:api` and `bun run dev:web` running, log in at http://localhost:3001/login with an account `bun run db:seed` printed, and screenshot the page before and after a visual change. For a review of many screens, use the seeded test stack in `docs/qa/README.md`.
