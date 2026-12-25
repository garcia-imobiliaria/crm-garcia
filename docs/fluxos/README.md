# Fluxos

Uma página de fluxo conta um caminho do usuário no painel (ou no site) em imagens: a história, os passos e a mídia. Serve para entender o produto sem abrir o sistema e para revisar um PR que muda a tela. Uma página por história do usuário, em português, com o nome do arquivo em minúsculas e hífens (`docs/fluxos/<nome>.md`).

As imagens e GIFs não ficam no código: moram na branch `midia` (pasta `fluxos/<nome>/`) e a página os incorpora por link. Todas vêm do ambiente de teste com dados de exemplo, nunca da produção.

## Páginas

- [Aprovar uma solicitação](aprovar-solicitacao.md)
- [Cadastrar um contato](cadastrar-contato.md)
- [Cadastrar um imóvel com fotos](cadastrar-imovel.md)
- [Criar um contrato e gerar o documento](criar-contrato.md)
- [Encontrar um imóvel e enviar ao cliente](enviar-imovel.md)

## Modelo

```markdown
# <Título do fluxo>

## História do usuário

Como <perfil>, quero <o que>, para <por quê>.

## Passos

1. <O que a pessoa faz e o que vê.>
2. ...

## Mídia

<bloco de Markdown que `bun run midia:publicar -- --fluxo <nome>` imprime: tabela 1280 | 390 e o GIF>

Roteiro: `e2e/roteiros/<nome>.roteiro.ts`.
```

## Como gerar de novo

1. Escreva ou ajuste o roteiro em `e2e/roteiros/<nome>.roteiro.ts` (veja [docs/qa/README.md](../qa/README.md), "Roteiros").
2. `bun run midia <nome>` grava e converte; confira os arquivos em `e2e/midia-saida/`.
3. `bun run midia:publicar -- --fluxo <nome>` publica na branch `midia` e imprime o bloco da seção "Mídia".
4. Cole o bloco na página e faça o commit só do `.md`.

Quando a tela mudar, repita os passos 2 e 3: a pasta do fluxo na branch `midia` é substituída e os links da página continuam valendo.
