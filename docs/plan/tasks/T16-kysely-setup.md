# T16 — Kysely setup and first modules

Size L · Depends on: T15 · Workstream W6

## Goal

Database access is typed from the real schema. Kysely with generated types replaces `pool.query<T>()` (whose row types are unchecked assertions) in auth, users, features, form options and properties.

## Read first

- `packages/core/src/db/*`, `packages/core/src/properties/*`, `packages/core/src/services/{filtrosImoveis,fichaCompleta,alterarImovel,acessoImoveis,caracteristicas,contatosVinculados,complementosImovel}.ts`, `packages/core/src/auth/*`
- Kysely docs: https://kysely.dev/docs/getting-started (PostgreSQL dialect), `kysely-codegen` README

## Steps

1. Add `kysely` to `@crm/core` and `kysely-codegen` (dev) to `@crm/database`. Script `db:types` in `@crm/database`: `kysely-codegen --dialect postgres --url <built from DB_* env> --out-file src/generated/db.ts --runtime-enums false`; root alias `bun run db:types`. Generate from a database migrated to the latest migration; commit the generated file. Exclude `src/generated/**` from lint and from the "no casts" checks.
2. `packages/core/src/db/kysely.ts`: `export const db = new Kysely<DB>({ dialect: new PostgresDialect({ pool }) })`, reusing the existing pg pool so test schemas (`search_path`) keep working. Transactions: `db.transaction().execute(async (trx) => …)`; pass `trx` (type `Transaction<DB>`) to helpers that used `PoolClient`/`Executor`.
3. Rewrite queries in the listed modules:
   - Prefer the query builder. For expressions the builder cannot express (`jsonb_agg`, `FILTER`, `= ANY`, `to_regclass`, arithmetic on columns), use `sql<ResultType>\`…\`` with parameters; identifiers only through `sql.ref()`/`sql.table()` with values from code allowlists. Never `sql.raw()` with input.
   - `unico()` becomes `executeTakeFirstOrThrow(() => new DomainError(…))` or `executeTakeFirst()` plus an explicit check.
   - Remove the hand-written row interfaces in `tipos.ts` that the generated types replace; keep API-facing types coming from `@crm/shared`.
4. Map numeric columns deliberately: pg returns `numeric` as string. Keep the current JSON output (strings where the API sends strings today). Do not change response shapes.
5. Remaining modules keep `pool.query` until T17.

## Done when

- `grep -rn "pool.query\|client.query" packages/core/src/{auth,features,form-options,properties} packages/core/src/services/{filtrosImoveis,fichaCompleta,alterarImovel,acessoImoveis,caracteristicas,contatosVinculados,complementosImovel}.ts` prints nothing.
- Full gate passes.

## Commits

1. `build(database): generate Kysely types from the schema`
2. `refactor(core): type auth, features and property queries with Kysely`
