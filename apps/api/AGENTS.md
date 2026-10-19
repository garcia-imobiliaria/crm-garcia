# API structure

Read this before adding or changing an endpoint.

## Where things are

- `src/app.ts` wires middleware, the public routes (`/publico/*`, `/integracoes/grupo-olx.xml`), `/health` and the routers under `/api`; `src/server.ts` checks the configuration (`configuracao.ts`) before importing the app.
- `src/routes/`: `usuarioRoutes.ts` (login, password reset, users) and `imovelRoutes.ts` (every other domain), with the role middleware (`autorizar`) on each route.
- `src/controllers/`: parse the request, call the domain, shape the response. `src/validacoes/parametros.ts`: route parameters.
- Business rules live in `@crm/domain` (`packages/domain/src/<modulo>/`): contratos, imoveis, contatos, arquivo, usuarios, portais, enderecos, armazenamento, acesso, and `comum` (`pool`, `transacao`, `tipos`, `email`). Import them as `@crm/domain/<modulo>/<arquivo>`. The domain may not import Express, Next, React or anything under `apps/` (lint).
- **Module pattern** (done for `contratos`, the model for the others): `servico.ts` holds the operations (user + input in, data or a `Documento` out, domain errors with status), `repositorio.ts` holds the Drizzle queries, and the controller only reads the request and writes the response. `comum/conexao.ts` gives both the Drizzle client and the raw `pg` executor over the same connection, so unmigrated services share the transaction.
- The schema and migrations live in `@crm/database` (`packages/database`, Drizzle); the API connects through `opcoesPool` (`src/db/pool.ts`). Queries are still raw `pg` until the domain package (F-14) moves them to Drizzle.
- Contract templates (`.docx`) live in `packages/domain/modelos/contratos/`; the image ships them.

## Rules for new code

- **No new SQL in controllers.** Many controllers still query directly; the domain package (F-14 in `docs/plan/F.md`) removes it, and F-15 moves the routes into Next.js. New queries go in a domain function that receives an `Executor`, so a transaction can wrap it. A controller you change should end with less SQL, not more.
- Requests and responses have a zod contract in `packages/shared/src/contracts/`; the panel and the tests parse with it. Fields that depend on the role are optional in the contract, and a test reads the raw body to prove a profile does not get them.
- Errors answer `{ sucesso: false, mensagem }` in pt-BR, with the field errors when the form needs them. Throw a domain error with its status and let the controller's handler answer; do not catch to log and rethrow.
- Files: size limits and magic-byte checks stay at the edge (`express.raw` limits on the route, checks in the service).

## Adding an endpoint

1. Write the stack test first in `test/stack/` (success, 400, each role, 404, concurrency where state is shared); parse with `checked` and the contract, read the raw body (`rawData`, `rawItems`) to assert a field is absent.
2. Add the contract in `packages/shared`, the route with its role check, the controller and the service.
3. Allow the path in the panel proxy (`apps/web/lib/rotas-api.ts`); without it the browser gets 404.
4. The stack run fails if a panel route has no test (`STACK_ROUTE_COVERAGE=1`).

## Test projects

`bun run test` (unit, `test/*.test.ts`), `test:stack` (`test/stack/`, real panel + API on a throwaway schema, serial), `test:integration` (`test/integration/`, in-process and the real LibreOffice conversion), `test:smoke`. The support code in `test/support/` boots the stack (`ambiente.ts`) and serves it for Playwright and manual QA (`servidor-e2e.ts`).
