# API structure

Read this before adding or changing an endpoint.

## Where things are

- `src/app.ts` wires middleware, the public routes (`/publico/*`, `/integracoes/grupo-olx.xml`), `/health` and the routers under `/api`; `src/server.ts` checks the configuration (`configuracao.ts`) before importing the app.
- `src/routes/`: `usuarioRoutes.ts` (login, password reset, users) and `imovelRoutes.ts` (every other domain). Routes authenticate and parse; they do not check the role.
- `src/controllers/`: parse the request, call the domain, shape the response. `src/validacoes/parametros.ts`: route parameters.
- Business rules live in `@crm/domain` (`packages/domain/src/<modulo>/`): contratos, imoveis, contatos, arquivo, solicitacoes, usuarios, vitrine, portais, enderecos, armazenamento, acesso, and `comum` (`conexao`, `erros`, `registro`, `tipos`, `email`). Import them as `@crm/domain/<modulo>/<arquivo>`. The domain may not import Express, Next, React or anything under `apps/` (lint).
- **Module pattern** (every module): `servico.ts` holds the operations (user + input in, data or a `Documento` out, `ErroDominio` with its status). An operation that only some roles may run calls `exigirPerfil(usuario, ...)` (`acesso/perfis.ts`) as its first statement, so every caller gets the check; `packages/domain/test/<modulo>/permissoes.test.ts` lists each operation's roles (`testarPerfis`). `repositorio.ts` holds the queries, and the controller only reads the request and writes the response (`tratarErroDominio` in `controllers/erros.ts` answers domain errors). `comum/conexao.ts` gives the Drizzle client (`banco`) and the raw `pg` executor over the same connection, so both share a transaction. Queries are Drizzle; a repository keeps SQL where Drizzle does not fit (the catalogue filters, the accent-free showcase search, aggregates, inserts of validated numerics), always parameterized.
- In a single-table Drizzle `SELECT`, an interpolated column (`${tabela.coluna}`) is written without its table, so a correlated subquery inside a `sql` template must name the outer column by hand (`imoveis.id`); otherwise it binds to the inner table.
- The schema and migrations live in `@crm/database` (`packages/database`, Drizzle). Row types derive from it (`Imovel`, `ContatoGravado`); JSON columns are typed with `$type` from the shared contracts.
- Contract templates (`.docx`) live in `packages/domain/modelos/contratos/`. Open them with a literal `new URL("...", import.meta.url)`: Vercel ships only the files it can trace (`tools/ci/test/api-function.test.ts`). For the same reason domain imports name the source path (`@crm/domain/src/<modulo>/...`) and workspace packages have no `.ts` in `main`.

## Rules for new code

- **SQL only in repositories** (lint): in `packages/domain/src`, `.query()` and Drizzle builders on `banco` are allowed only in `repositorio.ts` and `comum/transacao.ts`; `apps/api/src` may not import `pg`, `@crm/database` or the domain's connection modules (only `server.ts` closes the pool, by dynamic import). F-15 moves the routes into Next.js route handlers over the same services.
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

A domain operation's orchestration (locks, ordering, several modules in one transaction) is tested without HTTP in `packages/domain/test/integration/`: `usarBancoDescartavel()` (`test/apoio/banco.ts`) gives each file a throwaway database, and `bun run --filter @crm/domain test:integration` runs them. The stack tests keep pinning the HTTP contract.
