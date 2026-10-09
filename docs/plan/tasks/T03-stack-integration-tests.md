# T03 — Stack-level integration tests

Size L · Depends on: T02 · Workstream W2

## Goal

The integration suite exercises the application only through the browser-facing surface — Next.js `/api/*` with the session cookie, exactly like the panel — against one running stack (built panel + API + isolated schema + Mailpit). The same tests must later pass unchanged after Express is removed (T06–T15); that is the regression proof for the server merge.

## Read first

- `apps/api/test/integration/crm.test.ts` (the 42 tests to port)
- `apps/api/test/support/ambiente.ts`, `apps/api/test/smoke/painel.test.ts`
- `apps/api/vitest.config.ts`, `apps/api/src/services/email.ts`
- `apps/web/app/api/[...path]/route.ts` (what the panel's API surface allows)
- `packages/testing/src/*` (T02)

## Steps

1. **Mailpit.** Add a `mail` service to `docker-compose.yml`: image `axllent/mailpit` (pin the current minor tag), ports `127.0.0.1:${CRM_SMTP_PORT:-1025}:1025` and `127.0.0.1:${CRM_MAIL_UI_PORT:-8025}:8025`, env `MP_SMTP_AUTH_ACCEPT_ANY=1`, `MP_SMTP_AUTH_ALLOW_INSECURE=1`. `db:up` starts it too (`docker compose up -d --wait db mail`). Add the same service to the `integration` job in `.github/workflows/ci.yml`.
2. **Local insecure SMTP.** In `apps/api/src/services/email.ts`, accept `SMTP_INSECURE_LOCAL=true` **only** when `SMTP_HOST` is `localhost` or `127.0.0.1`: then any port is allowed and the transport uses `secure: false, requireTLS: false, ignoreTLS: true`. Everything else keeps the current rules. Add unit tests for: enabled with localhost, ignored with another host, current 465/587 rules unchanged. Document the variable in `apps/api/.env.example` (commented, local only).
3. **One stack per run.** Create `packages/testing/src/stack-client.ts`: `StackClient(baseUrl)` with `login(email, password)` returning a `Session` that keeps the `crm_sessao` cookie and sends `Origin: baseUrl`; methods `get/post/put/delete(path, body?)` and `upload(path, bytes, contentType, fileName?)` returning `{ status, headers, json: unknown, text }`; `json` is parsed by the caller with T01 schemas. Add `mailpit.ts` with `latestMessageTo(address)` using Mailpit's HTTP API (`/api/v1/search?query=to:<address>`, then `/api/v1/message/<id>`), polling up to 5 s.
4. Make `apps/api/test/support/ambiente.ts` also set `SMTP_HOST=127.0.0.1`, `SMTP_PORT=<CRM_SMTP_PORT or 1025>`, `SMTP_USER=test`, `SMTP_PASS=test`, `SMTP_FROM=no-reply@teste.example`, `SMTP_INSECURE_LOCAL=true` before starting the processes, and expose `jwtSecret` on the returned object (tests sign expired tokens with it).
5. Create `apps/api/test/support/global-stack.ts` (Vitest `globalSetup`): build check (fail with a clear message if `apps/web/.next` is missing), `subirAmbiente()`, `provide("baseUrl", …)`, `provide("jwtSecret", …)`; teardown calls `encerrar()`. Add a Vitest project `stack` (`test/stack/**/*.test.ts`, `globalSetup`, timeouts 30 s/240 s) and declare the provided keys' types (`declare module "vitest" { export interface ProvidedContext { baseUrl: string; jwtSecret: string } }`).
6. **Port the tests.** Split `crm.test.ts` into `apps/api/test/stack/<domain>.test.ts` files (auth, users, properties, photos, documents, contacts, archive, closing, edit-requests, deletion-requests, public, olx, password-reset). Rewrite each test with `StackClient`, builders (`buildProperty`, …) and schema parsing. Paths are the panel's: `/api/<path>`. Public endpoints (`/publico/*`) are not reachable through the panel today: keep those tests in step 7.
   - Assertions must not depend on data created by other files: search by the unique titles the builders generate, never assert global totals.
   - Expired/invalid session tests: set the cookie to a token signed with `jwtSecret` and `expiresIn: -1`.
   - Password reset: read the email from Mailpit instead of spying on the email service.
7. **In-process leftovers.** Tests that need spies or the Express app object (pool `connect` failure, direct controller call, SMTP failure path, `configurado() === false` returning 503, `/publico/*` endpoints) move to `apps/api/test/integration/internal.test.ts`, unchanged in approach. List them in STATUS notes: slices T08–T14 port each one to core tests.
8. Delete `crm.test.ts` only when the number of tests in `stack/` + `internal.test.ts` is ≥ 42 and every original `test(...)` title maps to a new test (keep titles). Put the mapping old title → new file in the commit body.
9. Scripts: `apps/api` → `"test:stack": "bun --bun vitest run --project stack"`; root `test:integration` → `bun run build && bun run --filter @crm/api test:stack && bun run --filter @crm/api test:integration`. Update the CI `integration` job: build once, then stack, internal, smoke, e2e.

## Contracts are verified here

T01 wrote the contracts from the controllers; this task proves them against real responses. For every endpoint a test calls, the success body is parsed with the contract from `@crm/shared`; a failure means the contract (or the server) is wrong, and you fix the contract. Rules that came out of the T01 review:

- Use `StackClient` helpers that return the **raw** body next to the parsed one. Tests that assert a field is absent (public showcase privacy, hidden prices, no `senha_hash`, marketing never sees address fields) assert on the raw body; parsing strips unknown keys and would make them pass vacuously.
- A test that expects an error status asserts the status first and does not parse with a success contract.
- Remove `apps/api/test/tipos.ts` (the `Item`/`Resposta` bags) and every `as` cast in the tests, including `as unknown as Request/Response` (use small typed fakes).
- Convert one test at a time and run it; do not script the conversion.

## Constraints

- No production code change other than step 2.
- Tests do not import application modules except in `internal.test.ts`.

## Done when

- `bun run test:integration`, `bun run test:smoke`, `bun run test:e2e`, `bun run test` pass; `bun run check` and lint clean for touched files.
- `grep -rn "from \"../../src\|from \"../src" apps/api/test/stack` prints nothing.

## Commits

1. `feat(api): allow plaintext SMTP to a local test server`
2. `test: run integration tests against the full stack through the panel API`
3. `ci: add Mailpit to the integration job`
