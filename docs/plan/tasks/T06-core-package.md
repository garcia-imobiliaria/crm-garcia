# T06 — Core and database packages

Size M · Depends on: T05 · Workstream W5

## Goal

Framework-independent code moves out of `apps/api` into `packages/core` (domain, data access, services) and `packages/database` (migrations runner). Express keeps working by importing from these packages. Adds typed configuration and the `DomainError` type used by every slice.

## Read first

- `apps/api/src/db/*`, `apps/api/src/services/*`, `apps/api/src/validacoes/*`, `apps/api/src/tipos.ts`
- `apps/api/scripts/migrar.ts`, `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/eslint.config.mjs`, `apps/api/vitest.config.ts`
- [recipes/route-slice.md](../recipes/route-slice.md) (the blocks this task creates)

## Steps

1. Create `packages/core` (`@crm/core`, private, `"type": "module"`, `main: "src/index.ts"`) and `packages/database` (`@crm/database`). Each gets `tsconfig.json` (copy of `apps/api/tsconfig.json` with its own `include`), `eslint.config.mjs` (copy of the api config, same rules, paths adjusted), `vitest.config.ts`, scripts `check`, `lint`, `test`. Add both to root `workspaces`. Dependencies: core → `pg`, `jsonwebtoken`, `nodemailer`, `zod`, `@crm/shared`; database → `@crm/core`.
2. `git mv` into core, keeping file names: `apps/api/src/db/` → `packages/core/src/db/`, `apps/api/src/services/` → `packages/core/src/services/`, `apps/api/src/validacoes/` → `packages/core/src/validacoes/`, `apps/api/src/tipos.ts` → `packages/core/src/tipos.ts`. Leave Express-specific files (`express.d.ts`, controllers, routes, middlewares, `app.ts`, `server.ts`) in `apps/api`. Update imports across `apps/api` to `@crm/core/...` (add `exports` in core's `package.json`: `".": "./src/index.ts"` and `"./*": "./src/*.ts"`).
3. `packages/core/src/config.ts`: Zod schema for every server environment variable read in core (DB_*, DATABASE_URL, DB_SSL, DB_SSL_CA, JWT_SECRET, SMTP_*, SMTP_INSECURE_LOCAL, WEB_APP_URL, UPLOAD_DIR, LOGIN_*, OLX_*, GOOGLE_GEOCODING_API_KEY) with the same defaults the code applies today. `getConfig()` parses `process.env` on each call (tests change env between runs; do not cache). Replace direct `process.env.X` reads in core with `getConfig().X`. Keep behavior identical, including "missing value means feature disabled".
4. `packages/core/src/errors.ts`: `DomainError extends Error` with `readonly status` (union of 400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 429 | 503), `message`, optional `readonly errors: string[]`. Export a type guard `isDomainError`.
5. `git mv apps/api/scripts/migrar.ts packages/database/src/migrate.ts`; it imports the pool and transaction from core and resolves migrations from `packages/database/migrations`. Root scripts `db:migrate`/`db:init` → `bun run --filter @crm/database …`; keep `apps/api` scripts pointing to the new location until T15 (the env file is still `apps/api/.env`: scripts use `bun --env-file=../../apps/api/.env`).
6. Move unit tests of moved modules (`apps/api/test/validacoes.test.ts`, `qualidade.test.ts`, `regiaoPublica.test.ts`, `grupoOlx.test.ts`, `arquivos.test.ts`, `geocodificacao.test.ts` parts that test services) to `packages/core/test/` with `git mv`. Controller-level tests stay in `apps/api/test`.
7. `apps/api/test/support/ambiente.ts` imports migrate from `@crm/database`.

## Constraints

- No logic changes besides `getConfig()`. SQL, messages and responses unchanged.
- Core must not import `express`.

## Done when

- `grep -rn "from \"express\"" packages/core` prints nothing; `grep -rn "process.env" packages/core/src | grep -v config.ts` prints nothing.
- Full gate passes: `bun run format:check && bun run check && bun run lint && bun run test && bun run test:integration && bun run test:smoke && bun run test:e2e`.

## Commits

1. `refactor: move domain code into a core package`
2. `refactor: move the migration runner into a database package`
3. `feat(core): validate server configuration with Zod`
