# T10 — Slice: photos, files and documents

Size L · Depends on: T09 · Workstream W5

## Goal

Binary uploads, gallery management and file downloads run in Next.js, following [recipes/route-slice.md](../recipes/route-slice.md) and its upload/download rules.

## Routes

| Method | Path                           | Express handler                               | Notes                                                                   |
| ------ | ------------------------------ | --------------------------------------------- | ----------------------------------------------------------------------- |
| POST   | /api/imoveis/:id/fotos         | `fotoController.enviar`                       | image body (JPEG/PNG/WebP), 10 MB, 201 with gallery                     |
| PUT    | /api/imoveis/:id/fotos/ordem   | `fotoController.ordenar`                      | 409 when the list is stale                                              |
| PUT    | /api/imoveis/:id/fotos/:fotoId | `fotoController.renomear`                     |                                                                         |
| DELETE | /api/imoveis/:id/fotos/:fotoId | `fotoController.remover`                      | deletes the local file after commit                                     |
| POST   | /api/imoveis/:id/fotos/remover | `fotoController.removerLote`                  |                                                                         |
| GET    | /api/arquivos/:nome            | `fotoController.ler`                          | stream the file with the proxy's security headers; 404 when not allowed |
| POST   | /api/imoveis/:id/documentos    | `cadastroAvancadoController.anexar`           | PDF body, 10 MB, `X-File-Name` header (URI-encoded)                     |
| GET    | /api/documentos/:id            | `cadastroAvancadoController.lerDocumento`     | contracts only for management (403 message as today)                    |
| DELETE | /api/documentos/:id            | `cadastroAvancadoController.removerDocumento` |                                                                         |

Core: `packages/core/src/photos/*.ts`, `packages/core/src/documents/*.ts`; file storage stays in `services/arquivosLocais.ts`. For streaming, read the file with `fs.createReadStream` wrapped in a web `ReadableStream`, or `Bun.file()`; keep `Content-Type` from the stored extension.

## Done when

Full gate passes; photo and document e2e specs (T05) green; Express no longer registers these routes.

## Commit

`refactor: serve photos, files and documents from Next.js`
