# Graphify local — avaliação de 28/09/2026

Instalado `graphifyy==0.9.71` em `.tools/graphify`, com Python 3.14. Não altera dependências do CRM nem a configuração global do Codex. Projeto oficial: https://github.com/Graphify-Labs/graphify.

Uso no PowerShell, a partir da raiz do projeto:

```powershell
.\tools\graphify.ps1 -Action refresh
.\tools\graphify.ps1 -Action query -Question 'qualidadeImovel' -Budget 800
```

A extração usa somente AST local (`--code-only --no-cluster`), sem APIs de IA, rotulagem por modelos ou banco de dados. `.graphifyignore` exclui dependências, uploads, mídia, documentos, backups, configurações JSON e scripts antigos de importação/exploração. `.gitignore` exclui ambiente e índice. Consultas podem registrar logs locais no cache do Graphify.

O primeiro índice levou cerca de 9 segundos. Após excluir os scripts antigos, foram indexados 94 arquivos de código, com 475 nós e 1.080 relações. A consulta sobre `qualidadeImovel` encontrou o serviço, seu controlador, montagem da ficha e testes relacionados. O limite de 500 tokens truncou resultados: aumentar seletivamente ou restringir o símbolo, nunca carregar todo o grafo.

Vale usar como apoio para navegação entre módulos. Para localizar um texto ou editar um arquivo conhecido, `rg` continua mais simples. Não foi medida economia percentual de tokens; comparar com leitura indiscriminada de todo o repositório não representa nosso fluxo habitual. Relações inferidas, imports dinâmicos e linhas desatualizadas exigem confirmação no código. Atualizar quando iniciar investigação após mudanças relevantes.

Reinstalação opcional, se o ambiente local for removido:

```powershell
python -m venv .tools/graphify
.\.tools\graphify\Scripts\python.exe -m pip install --only-binary=:all: graphifyy==0.9.71
```

Não executar extração sem `--code-only`, comandos de rotulagem ou instalação global automática: são funcionalidades diferentes desta configuração local.
