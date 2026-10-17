# Decision: database access with Drizzle (D7)

Status: accepted by the user on 2026-10-17. Replaces the parked Kysely decision of 2026-10-13.

## Why Drizzle

The user prefers migrations generated from the schema over hand-written SQL migrations. Drizzle keeps the schema in TypeScript (`packages/database`), `drizzle-kit generate` writes the SQL migration from the difference, and the queries are typed by the same schema, so there is one source of truth for tables, columns and types.

## Trade-offs, written down so they are handled on purpose

The 2026-10-13 analysis (127 query sites, measured on `apps/api`) preferred Kysely because the SQL leans on PostgreSQL features. With Drizzle they are handled like this:

| Need | With Drizzle |
| --- | --- |
| Row locks (`FOR UPDATE`, 16 uses) | `.for("update")` on selects; transactions with `db.transaction`. |
| jsonb aggregation, `LATERAL`, `FILTER (WHERE …)`, `translate()` search | The `sql` template, with parameters; identifiers only from code. A query that needs it stays readable in one place of its module. |
| CHECK constraints, partial unique indexes, advisory locks | `check()` and `uniqueIndex().where()` in the schema; anything Drizzle cannot express goes in a custom migration (`drizzle-kit generate --custom`), reviewed like code. |
| Concurrency rules the stack tests assert (one closing, one review decision, unique contacts) | Unchanged: the same transactions and constraints, now typed. The stack tests are the proof. |
| Test schemas per run (`search_path`) | The client takes the connection; tests keep creating a throwaway schema. |

## Migration path

- **Baseline:** before go-live the schema is free to change ([pre-go-live-schema.md](pre-go-live-schema.md)). The 19 SQL migrations are replaced by one baseline: the schema is introspected (`drizzle-kit pull`) from a database migrated with today's files, cleaned into modules, and `drizzle-kit generate` produces migration `0000`. Local databases are re-created once (`db:init` on an empty database, then `db:seed`).
- **From then on:** change the schema in TypeScript, run `drizzle-kit generate`, review the SQL in the PR, apply with `drizzle-kit migrate` (CI and the deploy job run it). CI fails when the schema and the committed migrations disagree.
- **Driver:** `pg` (node-postgres) on Cloud Run and locally; Neon's serverless driver if a function host needs it. Both work with Drizzle.

## Guardrails

- Only `packages/database` and the repositories in `packages/domain` import the client; lint forbids it elsewhere.
- No `SELECT *` equivalents that return whole rows to the HTTP layer without a contract; responses keep their zod contracts.
- After go-live, migrations are append-only and convert data (roadmap guardrail 7).

## Revisit when

- More than about a quarter of the queries need the `sql` template; then the builder is not paying for itself.
