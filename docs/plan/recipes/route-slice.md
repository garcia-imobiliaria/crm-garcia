# Recipe: move one domain slice from Express to Next.js

Every slice task (T08–T14) applies this recipe to the routes it lists. T06 and T07 create the building blocks named here; read their STATUS notes first in case a name changed.

## Building blocks (created by T06–T07)

| Block                        | Location                                    | Purpose                                                                                                             |
| ---------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `DomainError`                | `packages/core/src/errors.ts`               | `new DomainError(status, message, errors?)`; thrown by use cases instead of writing a response                      |
| `pool`, `transacao`, `unico` | `packages/core/src/db/`                     | Same functions as the old `apps/api/src/db/*`                                                                       |
| `getConfig()`                | `packages/core/src/config.ts`               | Typed, Zod-validated environment                                                                                    |
| `loadSessionUser(token)`     | `packages/core/src/auth/session.ts`         | JWT check + active user + session version, returns `Usuario \| null`                                                |
| `route()`                    | `apps/web/lib/server/route.ts`              | Wraps a Route Handler: origin check, session, role check, body/params/query parsing with Zod, error → JSON envelope |
| `requireUser(perfis?)`       | `apps/web/lib/server/session.ts`            | For server components: returns the user or redirects (`/login`, or `/?aviso=sem-permissao`)                         |
| Request/response schemas     | `packages/shared/src/contracts/<module>.ts` | Created in T05                                                                                                      |

`route()` signature (T07 defines it exactly; summary):

```ts
export const GET = route(
	{ auth: "user", perfis: ["administrador", "gerente"], params: IdParams, query: ListQuery },
	async ({ user, params, query }) => ({
		status: 200,
		body: { sucesso: true, dados: await listX(user, query) },
	}),
);
```

## Steps per slice

1. **Inventory.** List the slice's Express routes (method, path, middlewares such as `autorizar(...)`, `validarId`) from `apps/api/src/routes/*.ts`, the controller functions they call, and every test that hits those paths: `grep -rn "<path fragment>" apps/api/test e2e/specs`.
2. **Use cases in core.** For each controller function create a function in `packages/core/src/<module>/<verb-noun>.ts` (English file and function names, e.g. `list-features.ts` → `listFeatures`).
   - Signature: `(user: Usuario, input: <Contract>Input) => Promise<<Contract>Output>`; public use cases take no `user`.
   - Move the body from the controller. Replace reads of `req.body`/`req.params`/`req.query` with the typed `input`. Replace every `res.status(n).json({ sucesso: false, mensagem })` with `throw new DomainError(n, mensagem)` (keep the exact message text). Return the data that was in `dados`, plus any extra top-level fields the response had (`total`, `page`, `total_paginas`, …) as an object.
   - Keep the SQL text identical. Keep transactions (`transacao`) where they were.
   - Remove `try/catch` blocks that only forwarded to `next(erro)`; `route()` handles unknown errors.
3. **Route Handler.** Create `apps/web/app/api/<same path segments>/route.ts` (dynamic segments as `[id]`, `[fotoId]`, `[nome]`). Export one constant per method built with `route()`. Rebuild **exactly** the JSON the Express controller sent (same keys, same status codes, same headers such as `Retry-After`, `Content-Type`, `Cache-Control`). The existing catch-all proxy stays until T15; a specific route file takes precedence over `app/api/[...path]`, so the slice switches over as soon as the file exists.
4. **Server components.** Replace `buscarApi(...)` calls that read this slice in `apps/web/app/**/page.tsx` with direct calls to the core use cases, using `requireUser()` for the user. Keep the page output unchanged.
5. **Remove the old path.** Delete the Express routes and controller functions of the slice (and the controller file once empty), and remove the slice's entries from the `rotas` allowlist in `apps/web/app/api/[...path]/route.ts`.
6. **Tests.**
   - Stack tests (T02) must pass **unchanged** except for removing Express-only setup. If one fails, the Route Handler differs from Express: fix the handler, not the test.
   - In-process tests that used the Express app or spies (`vi.spyOn` on email, pool) move to `packages/core/test/<module>.test.ts` and call the use case directly against the test schema (use `packages/testing` helpers).
   - Add a unit test per use case for each `DomainError` branch that no stack test covers.
7. **Gate.** `bun run format:check && bun run check && bun run lint && bun run test && bun run test:integration && bun run test:smoke && bun run test:e2e`. All green, no new lint problems, touched files lint-clean (JSDoc included).
8. **Commit** with the message the task gives. Update STATUS.md.

## Rules specific to slices

- Do not change behavior. A slice that needs a behavior change stops and asks.
- Do not rename database columns or JSON fields (that is T20–T22).
- Uploads and downloads: read the body with the size limits and content types the proxy enforced (`apps/web/app/api/[...path]/route.ts`): JSON 1 MB, images and PDFs 10 MB, `415`/`413` messages as they are today. Serve files with the headers the proxy set (`Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'`).
- Never return `token` in a response body; the session cookie is set by `route()`/auth handlers only.
