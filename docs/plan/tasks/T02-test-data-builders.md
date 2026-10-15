# T02 — Test data builders with Faker

Size M · Depends on: T01 · Workstream W1

## Goal

A `packages/testing` workspace provides deterministic, realistic test data (Brazilian names, addresses in João Pessoa/PB, valid CPF/CNPJ, coherent prices) typed by the T01 contracts, plus small generated images. Today tests only seed five fixed accounts and hand-write payloads.

## Read first

- `packages/shared/src/contracts/properties.ts`, `contacts.ts`, `archive.ts`, `users.ts` (T01)
- `apps/api/src/validacoes/imovel.ts`, `apps/api/src/services/complementosImovel.ts`, `apps/api/src/controllers/contatoController.ts` (accepted values and limits)
- `apps/api/test/support/contas.ts`, `apps/api/test/support/afirmar.ts`

## Steps

1. Create `packages/testing` (`@crm/testing`, private, `"type": "module"`, `main: "src/index.ts"`) with `tsconfig.json`, `eslint.config.mjs` (same pattern as `e2e/`; JSDoc rules on for `src/**`), `vitest.config.ts`, scripts `check`, `lint`, `test` (`bun --bun vitest run`). Add it to the root `workspaces`.
2. Dependencies: `@faker-js/faker` (latest), `@crm/shared` (`workspace:*`). The package must not use Bun-only APIs (it is also imported by Playwright under Node).
3. `git mv apps/api/test/support/contas.ts packages/testing/src/accounts.ts` and `git mv apps/api/test/support/afirmar.ts packages/testing/src/assert.ts`; update all imports (apps/api tests, e2e).
4. `src/faker.ts`: export a `faker` instance from `fakerPT_BR`, seeded from `process.env.TEST_SEED` or the constant `20261009`; export `reseed(seed: number)`.
5. `src/documents.ts`: `cpf()` and `cnpj()` with valid check digits (11 and 14 digits, no punctuation), `phone()` matching `/^[+()\d\s.-]{8,30}$/` (Brazilian mobile format), `postalCode()` (8 digits within 58000000–58099999).
6. `src/images.ts`: `png({ width, height, rgb })` returning a `Uint8Array` with a valid PNG (signature, IHDR, one IDAT with zlib-deflated rows each prefixed by filter byte 0, IEND; CRC32 via `zlib.crc32` from `node:zlib`). `jpegLikeName()` is not needed; tests upload PNG.
7. `src/builders/`: `buildProperty(overrides?)`, `buildContact(overrides?)`, `buildUser(role, overrides?)`, `buildArchiveEvent(overrides?)`, `buildDocumentPdf()` (minimal valid PDF bytes). Each returns the T01 input type (`z.input<typeof CreatePropertyInput>` etc.). Rules for `buildProperty`:
   - `tipo_imovel` from the known base types; `finalidade` weighted (venda 50 %, aluguel 30 %, combinations 15 %, temporada 5 %); prices coherent with type and purpose (apartment sale 250 000–1 800 000, rent 1 200–9 000, daily 180–900); area 30–600 m²; bedrooms 0–5 depending on type; coordinates inside lat −7.25…−7.05, lng −34.95…−34.79; real neighborhoods of João Pessoa (Manaíra, Tambaú, Cabo Branco, Bessa, Altiplano, Bancários, Torre, Centro, Miramar, Jardim Oceania); `titulo` built from type + neighborhood + a short unique suffix.
8. `src/index.ts` re-exports everything.
9. `test/builders.test.ts`: for 200 seeds, every builder output passes its T01 input schema `.parse`; CPF/CNPJ check digits verify; `png()` output starts with the PNG signature and has the requested IHDR size.

## Constraints

- Builders never hit the network or the database. Persistence comes in T03/T04 through HTTP.
- Deterministic: the same seed produces the same data.

## Done when

- `bun run check`, `bun run lint` (new package clean), `bun run test` pass; the new package's tests run in `bun run test`.

## Commits

1. `test: add a testing workspace with Faker builders and generated images`
