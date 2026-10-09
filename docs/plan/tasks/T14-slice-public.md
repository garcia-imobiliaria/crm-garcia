# T14 — Slice: public site, OLX feed and geocoding

Size M · Depends on: T10 · Workstream W5

## Routes

| Method | Old path (Express)         | New location in Next.js                                                     | Handler / notes                                                                                            |
| ------ | -------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| GET    | /publico/imoveis           | `app/api/publico/imoveis/route.ts`                                          | `vitrineController.listar`; public, no cookie                                                              |
| GET    | /publico/imoveis/:id       | `app/api/publico/imoveis/[id]/route.ts`                                     | `vitrineController.buscar`                                                                                 |
| GET    | /publico/fotos/:nome       | served by `app/site/midia/[nome]/route.ts` directly from core (no HTTP hop) | `vitrineController.foto`                                                                                   |
| GET    | /integracoes/grupo-olx.xml | `app/integracoes/grupo-olx.xml/route.ts`                                    | `grupoOlxController.feed`; token compared in constant time; 404 otherwise; `Content-Type: application/xml` |
| GET    | /api/integracoes/grupo-olx | `app/api/integracoes/grupo-olx/route.ts`                                    | `grupoOlxController.conferir`; management roles                                                            |
| POST   | /api/geocodificacao        | `app/api/geocodificacao/route.ts`                                           | `geocodificacaoController.localizar`                                                                       |

Core: `packages/core/src/showcase/`, `packages/core/src/olx/`, `packages/core/src/geocoding/`. `apps/web/lib/vitrine.ts` and the site pages call core directly instead of fetching `API_URL`. Move the `/publico/*` tests from `internal.test.ts` to `apps/api/test/stack/public.test.ts` against the new `/api/publico/*` paths (the only path change allowed in this phase: these endpoints were not reachable through the panel before). Follow [recipes/route-slice.md](../recipes/route-slice.md).

## Done when

Full gate passes; site and OLX e2e green; nothing in `apps/web` reads `API_URL` except the catch-all proxy (removed in T15).

Tell the user: the OLX feed is now served by the web host at `/integracoes/grupo-olx.xml`.

## Commit

`refactor: serve the public site, OLX feed and geocoding from Next.js`
