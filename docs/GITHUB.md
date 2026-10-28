# Repositório privado

Destino: `Hermano-Neto/crm-garcia`, com visibilidade privada.

O repositório reúne `apps/web`, `apps/api`, o esquema do banco e as migrações (`packages/database`, Drizzle), testes e documentação. As dependências são instaladas uma única vez com `bun install` na raiz (workspaces Bun, `bun.lock`).

Os arquivos `.env`, fotos enviadas, banco PostgreSQL, backups, exportações e ferramentas locais ficam fora do Git. Em outro computador, configure os ambientes a partir dos arquivos `.env.example` e restaure os dados por um processo separado. O GitHub guarda o código; não substitui o backup do banco ou das fotos e não publica o site automaticamente.

Antes de cada envio, confira `git status` e `git diff --cached`. Trabalhe a partir da raiz do projeto para incluir tanto a API quanto o site. Não altere a visibilidade para pública sem revisar todo o histórico.
