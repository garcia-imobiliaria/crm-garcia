# Decision: one Next.js app with a domain package (D6)

Status: accepted by the user on 2026-10-17. Reverses "Merge Express into Next.js" from the roadmap's _Dropped_ list.

## Context

The CRM runs as two processes: the Express API (`apps/api`, 68 routes, about 10.5k lines, 112 queries) and the Next.js panel (`apps/web`). The panel reaches the API through a catch-all proxy (`app/api/[...path]/route.ts`) with a route allowlist (`lib/rotas-api.ts`) that swaps the session cookie for a bearer token, and server components call the API over HTTP (`lib/api-server.ts`). Every deploy needs two images, two services and the network path between them. The roadmap had dropped the merge because `docs/ESCOPO.md` keeps business rules in the API for a future app; that goal does not need a separate process.

## Decision

- **One deployable app:** `apps/web` (Next.js). Its route handlers under `app/api/` serve the JSON API at the same URLs the panel and the tests use today. Server components call the domain directly, without an HTTP hop.
- **Business rules in a package:** `packages/domain` holds one module per area (imóveis, contatos, contratos, arquivo, vitrine, portais, usuários, solicitações, documentos), each with its services and its database access. It knows nothing about HTTP, React or Next. A future app reuses it; route handlers and pages stay thin.
- **Database in a package:** `packages/database` holds the Drizzle schema, the client and the generated migrations ([database-access.md](database-access.md)).
- **Contracts** stay in `packages/shared` (zod), parsed by the panel and the tests as today.
- **Runtime:** Bun everywhere, including on Vercel (Bun runtime for Functions, public beta since October 2025: set `bunVersion` in `vercel.json`). If the beta blocks something, the fallback is the Node runtime, which needs replacements only for `Bun.password` and Bun's S3 client.
- **Not in the app:** PDF conversion runs in a Gotenberg service ([hosting.md](hosting.md)), because LibreOffice cannot run inside a function.

## How it moves (no big bang)

1. The domain package receives the services and SQL from `apps/api`, module by module, still called by Express (F-14).
2. Route handlers take over one module at a time; specific handlers win over the catch-all proxy, which keeps forwarding what has not moved yet. The stack tests already drive `/api/*` through the panel, so the same suite proves each step (F-15).
3. When the proxy forwards nothing, `apps/api`, the proxy, the allowlist and the API image are removed.

## Consequences

- One image, one service, one set of environment variables; no token swap, no proxy allowlist to keep in sync.
- Express-specific code changes shape: `express.raw` uploads become `request.arrayBuffer()` with the same limits, `res.sendFile` becomes a streamed `Response`, the login limiter and the retention timer move to PostgreSQL and a cron route (F-03), the client IP comes from the platform's forwarded header.
- `docs/ESCOPO.md` now says business rules live in the domain package, not in a separate API.
