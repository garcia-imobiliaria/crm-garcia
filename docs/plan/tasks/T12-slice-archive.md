# T12 — Slice: archive, closing and reopening

Size M · Depends on: T11 · Workstream W5

## Routes

| Method | Path                          | Express handler                                   |
| ------ | ----------------------------- | ------------------------------------------------- |
| GET    | /api/arquivo                  | `cadastroAvancadoController.listarArquivo`        |
| POST   | /api/arquivo                  | `cadastroAvancadoController.salvarArquivo` (create) |
| GET    | /api/arquivo/:id              | `cadastroAvancadoController.buscarArquivo`        |
| PUT    | /api/arquivo/:id              | `cadastroAvancadoController.salvarArquivo` (update) |
| POST   | /api/arquivo/:id/reabrir      | `arquivoReaberturaController.reabrir`             |
| POST   | /api/imoveis/:id/fechamento   | `fechamentoController.fechar`                     |

Core: `packages/core/src/archive/` (`list-archive.ts`, `create-archive-event.ts`, `update-archive-event.ts`, `get-archive-event.ts`, `reopen-archive-event.ts`) and `packages/core/src/closing/register-closing.ts`. As in T11, the shared create/update handler becomes two use cases. Follow [recipes/route-slice.md](../recipes/route-slice.md). Pages under `app/arquivo/**` call core directly.

## Done when

Full gate passes; archive and closing e2e green; Express no longer registers these routes; `cadastroAvancadoController.ts` is deleted if empty after T10 and this task.

## Commit

`refactor: serve archive, closing and reopening from Next.js`
