# T13 — Slice: edit and deletion requests

Size M · Depends on: T09 · Workstream W5

## Routes

| Method | Path                                         | Express handler                              |
| ------ | -------------------------------------------- | -------------------------------------------- |
| GET    | /api/solicitacoes-edicao                     | `edicaoController.listar`                    |
| POST   | /api/solicitacoes-edicao/:id/revisao         | `edicaoController.revisar`                   |
| POST   | /api/imoveis/:id/solicitacoes-exclusao       | `exclusaoController.solicitarExclusao`       |
| GET    | /api/solicitacoes-exclusao                   | `exclusaoController.listarSolicitacoes`      |
| POST   | /api/solicitacoes-exclusao/:id/revisao       | `exclusaoController.revisarSolicitacao`      |

Core: `packages/core/src/edit-requests/`, `packages/core/src/deletion-requests/`. Follow [recipes/route-slice.md](../recipes/route-slice.md). Pages `app/administracao`, `app/solicitacoes*` and the menu counters call core directly.

## Done when

Full gate passes; request e2e specs green; Express no longer registers these routes.

## Commit

`refactor: serve edit and deletion requests from Next.js`
