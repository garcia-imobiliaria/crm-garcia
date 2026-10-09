# T11 — Slice: contacts

Size M · Depends on: T09 · Workstream W5

## Routes

| Method | Path                        | Express handler (`contatoController`) | Notes                                                                                                                |
| ------ | --------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| GET    | /api/contatos               | `listar`                              | search, type filters (`recentes`, `duplicados`, roles), pagination                                                   |
| POST   | /api/contatos               | `salvar`                              | 201; duplicate detection messages unchanged                                                                          |
| GET    | /api/contatos/:id           | `detalhe`                             |                                                                                                                      |
| PUT    | /api/contatos/:id           | `salvar`                              | 200; the shared handler becomes two use cases (`create-contact.ts`, `update-contact.ts`) that share a private helper |
| POST   | /api/contatos/:id/historico | `historico`                           |                                                                                                                      |
| POST   | /api/contatos/:id/vinculos  | `vincular`                            |                                                                                                                      |

Core: `packages/core/src/contacts/`. Follow [recipes/route-slice.md](../recipes/route-slice.md). Pages under `app/contatos/**` call core directly.

## Done when

Full gate passes; contacts e2e green; Express no longer registers `/contatos*`.

## Commit

`refactor: serve contacts from Next.js`
