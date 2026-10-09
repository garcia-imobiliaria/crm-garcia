# T07 — Auth and session in Next.js

Size L · Depends on: T06 · Workstream W5

## Goal

Login, logout, session, password reset and user creation run in Next.js Route Handlers backed by `@crm/core`; the reusable `route()` wrapper and `requireUser()` exist for all later slices. Security behavior is preserved exactly, and the login rate limiter is fixed to key by client IP.

## Read first

- `apps/web/app/api/[...path]/route.ts` (cookie options, origin check, body limits, 401 cookie clearing, login/logout/reset handling)
- `apps/web/lib/api-server.ts` (`buscarApi`, `exigirPerfil`, `COOKIE_SESSAO`)
- `apps/api/src/middlewares/autenticar.ts`, `autorizar.ts`, `limitarLogin.ts`
- `apps/api/src/controllers/usuarioController.ts`, `recuperacaoController.ts`, `apps/api/src/routes/usuarioRoutes.ts`
- `apps/web/node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md`, `16-proxy.md`, `02-guides/authentication.md`
- [recipes/route-slice.md](../recipes/route-slice.md)

## Steps

1. **Core auth.** In `packages/core/src/auth/`:
   - `session.ts`: `signSessionToken(user)` and `loadSessionUser(token)` (the JWT verification, UUID check, active user and `versao_sessao` comparison from `autenticar.ts`).
   - `login.ts`, `password-reset.ts` (request + reset), `users.ts` (create user): use cases moved from the controllers, throwing `DomainError` with the current messages and statuses.
   - `rate-limit.ts`: `createRateLimiter({ max, windowMs, now })` returning `hit(key): { allowed: boolean; retryAfterSeconds: number }` (logic from `limitarLogin.ts`).
2. **Web server helpers** in `apps/web/lib/server/` (each file starts with `import "server-only";`; add the `server-only` package to the web app):
   - `cookies.ts`: cookie name and options copied from the proxy (`httpOnly`, `sameSite: "strict"`, `secure` rule, `path: "/"`, 8 h max age).
   - `client-ip.ts`: returns the first `x-forwarded-for` address when `TRUST_PROXY_HEADERS=true`, else `"direct"`. Add the variable to config docs: hosted environments behind a proxy set it to `true`. (Today all logins share one limiter because Express only sees the Next server's IP; this fixes it without trusting spoofable headers by default.)
   - `route.ts`: `route(options, handler)` returning a Route Handler. Options: `auth: "public" | "user"`, `perfis?: Perfil[]`, `params?`, `query?`, `body?` (Zod schemas from `@crm/shared`), `bodyKind?: "json" | "image" | "pdf"`, `rateLimit?: { limiter, key: "ip" }`. Behavior, in order: origin check for non-GET (403 `Origem da requisição inválida.`), content type and size limits (415/413 with the proxy's messages), session load from the cookie (401 `Faça login para continuar.` and cookie cleared), role check (403 with the Express `autorizar` message), Zod parsing (400 with the field messages), handler call, `DomainError` → `{ sucesso: false, mensagem, erros? }` with its status, unknown error → log with stack and 500 `Não foi possível concluir a operação.`. All JSON responses carry `Cache-Control: no-store`.
   - `session.ts`: `getSessionUser()` (reads the cookie, calls `loadSessionUser`) and `requireUser(perfis?)` (redirect to `/login` when absent; to `/?aviso=sem-permissao` when the role is not allowed).
3. **Route Handlers** (paths unchanged): `app/api/login/route.ts` (sets the cookie, returns `{ sucesso: true, usuario }` without token, rate-limited 20/15 min), `app/api/logout/route.ts`, `app/api/me/route.ts`, `app/api/login/config/route.ts`, `app/api/esqueci-senha/route.ts` (5/15 min), `app/api/redefinir-senha/route.ts` (10/15 min; clears the cookie on success), `app/api/usuarios/route.ts` (admin only). Remove these paths from the proxy allowlist and the Express routes.
4. **Proxy.** `apps/web/proxy.ts`: optimistic redirect to `/login` for panel pages when the session cookie is absent (exclude `/login`, `/esqueci-senha`, `/redefinir-senha`, `/site/**`, `/api/**`, `/_next/**`, static files). Pages still call `requireUser()`, which is authoritative.
5. Replace `exigirPerfil` and `buscarApi("/me")` usages in pages with `requireUser()`. The catch-all proxy keeps forwarding the remaining routes to Express with the Bearer token until T15.
6. Port the in-process tests from `apps/api/test/integration/internal.test.ts` that concern auth and password reset to `packages/core/test/auth.test.ts`; add unit tests for `route()` (origin, limits, roles, Zod errors, DomainError mapping) and for the rate limiter keyed by IP.

## Constraints

- Messages, statuses, cookie attributes and response shapes identical to today (stack tests prove it).
- Never put the JWT in a response body.

## Done when

- Full gate passes (format, check, lint, test, integration, smoke, e2e).
- `grep -rn "login\|esqueci-senha\|redefinir-senha\|\"me\"\|usuarios" apps/web/app/api/\[...path\]/route.ts` shows no auth routes left in the allowlist.

## Commits

1. `feat(core): add session, login, password reset and user use cases`
2. `feat(web): serve auth and users from Next.js route handlers`
3. `fix(web): rate-limit login attempts per client address`
