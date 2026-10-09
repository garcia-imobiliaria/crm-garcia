# T22 — English code and URLs in the web app

Size L · Depends on: T21 · Workstream W8

## Goal

The web app's files, identifiers, page URLs, API paths, query parameters, JSON envelope and cookie name are English per [glossary.md](../glossary.md).

## Steps

1. API paths: move Route Handler folders per the glossary's "API routes" table (`git mv`); update every caller (web client helpers, tests, e2e, seed). Query parameters: `busca`→`search`, `finalidade`→`purpose`, `tipo`→`type`, `pagina`/`page`→`page`, `limite`/`limit`→`limit`, `status=todos`→`status=all`, `exportar=1`→`export=1`, `aviso=sem-permissao`→`notice=forbidden`; check each list endpoint's contract for others and translate with the domain terms.
2. Envelope: `{ sucesso, mensagem, dados, erros }` → `{ success, message, data, errors }`, `total_paginas`→`total_pages` in `@crm/shared` envelope helpers, `route()`, and all consumers.
3. Cookie `crm_sessao` → `crm_session` (users log in again once; acceptable before go-live).
4. Pages: move folders per the "Page routes" table (`git mv`); typed routes (T19) report every broken link. The OLX feed moves to `app/feeds/olx.xml/route.ts`; tell the user the new feed URL.
5. Components and lib: `apps/web/app/components/` → `apps/web/components/` with the glossary's file names; `apps/web/lib/*` renames; identifiers in English.
6. Update e2e specs and the stack/smoke tests for the new URLs (selectors by visible pt-BR text stay).

## Done when

- `find apps/web/app -type d | grep -E "imovel|contatos|arquivo|solicitac|usuarios|integracoes|esqueci|redefinir|quem-somos|privacidade|midia|administracao"` prints nothing.
- Full gate passes.

## Commits

1. `refactor(web)!: English API paths, query parameters and envelope`
2. `refactor(web)!: English page routes`
3. `refactor(web): English component and module names`
