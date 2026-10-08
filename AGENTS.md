# Navegação do código

Graphify local disponível via `tools/graphify.ps1`. Para investigar relações entre vários arquivos, use `-Action query -Question 'simboloOuArquivo' -Budget 800`. Para alterações pontuais, prefira `rg` diretamente.

Atualize índices desatualizados com `-Action refresh` antes de confiar nas relações. Sempre confirme resultados no código e respeite instruções específicas das subpastas. O grafo pode omitir relações dinâmicas; não é fonte de verdade. Não leia o JSON inteiro no contexto.

Mantenha extração `--code-only --no-cluster`, sem provedores de IA, conexão ao banco ou indexação de uploads/credenciais. Não instale hooks globais nem execute indexação a cada pequena edição. Detalhes em `docs/GRAPHIFY.md`.
