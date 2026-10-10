# T18 — Strict JSON columns and domain gaps

Size M · Depends on: T29 · Workstream W7

## Goal

JSON columns have exact types, and the three places where the same fact is stored twice are reduced to one source of truth.

## Decisions (made here)

- `imoveis.dados_complementares` is described by a strict Zod schema `PropertyDetails` in `@crm/shared` with every known key (lists in `services/complementosImovel.ts` and `services/contatosVinculados.ts`), no catch-all/index signature. Unknown keys are rejected on write.
- Lot area: column `imoveis.area_terreno` is the source; `dados_complementares.area_terreno` is removed.
- Construction stage: column `imoveis.situacao` is the source, values `lancamento`, `em_construcao`, `pronto` (renamed in T20); `dados_complementares.etapa` (`projeto`, `construcao`, `pronto`) is removed with the mapping projeto→lancamento, construcao→em_construcao, pronto→pronto.
- Owners: table `imovel_proprietarios` is the source; `dados_complementares.proprietarios` is removed; reads join the table and writes go only to the table.

## Also in scope

- `edit_requests.changes` and `edit_requests.baseline` (contract `editRequestRecord`) and the archive snapshot use open records today; give them exact shapes (partial property plus the archive-only fields).
- Remove `propertyDetailsRead` (the lenient read) in `packages/shared/src/contracts/property-details.ts` once the CHECK forbids legacy keys, so reads and writes share one strict schema.

## Steps

1. Migration `packages/database/migrations/014_property_details_cleanup.sql`: DDL only, no back-fill (the project is not live and `db:seed` regenerates data). Add a CHECK that rejects the legacy keys `area_terreno`, `etapa` and `proprietarios` in `dados_complementares`, so the columns and the owners table are the only sources. The reset-and-reseed happens at T20; until then tell the user that existing local rows with those keys must be re-created (`db:seed` on a fresh schema, or `db:init` on an empty database). Run it on a fresh database.
2. `PropertyDetails` schema in `@crm/shared` (replaces `z.unknown()` values from T01); Kysely column type override for `dados_complementares` (`ColumnType<PropertyDetails, string, string>` via the codegen `--overrides` option or a typed wrapper), with Zod parsing when reading.
3. Typed schemas for the other JSON columns: `arquivo_eventos.dados` (archive snapshot), `solicitacoes_edicao.alteracoes` and `.base` (partial property), `imovel_historico.campos`, `contato_historico.campos`; apply them in core reads and writes.
4. Update the property form and details page to read/write lot area, construction stage and owners from their sources; contracts and builders follow. E2E and stack tests updated only where they asserted the removed keys.

## Done when

- `grep -rn "\[campo: string\]: unknown\|z.unknown()" packages apps --include=*.ts | grep -v node_modules` prints nothing.
- Full gate passes; a seeded database on the new schema shows every property's owners, lot area and stage from their own sources.

## Commits

1. `feat(database): forbid duplicated property details in JSON`
2. `refactor: type JSON columns with strict schemas`
