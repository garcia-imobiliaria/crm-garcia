# Encontrar um imóvel e enviar ao cliente

## História do usuário

Como corretor, quero achar no CRM o imóvel que o cliente pediu (por exemplo, um apartamento de 3 quartos para alugar em Manaíra) e enviar a página dele, para que o cliente veja no celular sem precisar de conta.

## Passos

1. Abra **Imóveis** pelo menu. A lista mostra os imóveis disponíveis, com o mapa ao lado (no celular, acima).
2. Toque em **Filtros avançados**. Escolha a **Finalidade** (Locação), preencha **Bairro**, **Tipo** e **Quartos (mínimo)** e toque em **Aplicar filtros**. A busca no alto da tela também procura por código, bairro, cidade, tipo e finalidade, mas não por número de quartos.
3. Confira os resultados e toque no cartão do imóvel.
4. Na ficha, confira fotos, preço, encargos, descrição e endereço.
5. Em **Imóvel no site**, toque em **Copiar link** e cole na conversa com o cliente. O cartão só aparece assim para imóveis ativos, disponíveis ou em negociação e com "Publicar no site" ligado.
6. O cliente abre o link sem login: vê fotos, características, bairro e preço (o endereço exato não aparece) e pode tocar em **Tenho interesse** ou **Agendar uma visita**, que abrem o WhatsApp da imobiliária.

## Mídia

Dados de exemplo. O ambiente de teste não acessa a internet, por isso os mapas aparecem vazios ou com aviso de erro.

| Tela | 1280 px | 390 px |
| --- | --- | --- |
| enviar-imovel-1-carregando-a-lista | ![enviar-imovel-1-carregando-a-lista 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-1-carregando-a-lista-1280.png?raw=true) | ![enviar-imovel-1-carregando-a-lista 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-1-carregando-a-lista-390.png?raw=true) |
| enviar-imovel-2-lista | ![enviar-imovel-2-lista 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-2-lista-1280.png?raw=true) | ![enviar-imovel-2-lista 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-2-lista-390.png?raw=true) |
| enviar-imovel-3-filtros | ![enviar-imovel-3-filtros 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-3-filtros-1280.png?raw=true) | ![enviar-imovel-3-filtros 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-3-filtros-390.png?raw=true) |
| enviar-imovel-4-resultados | ![enviar-imovel-4-resultados 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-4-resultados-1280.png?raw=true) | ![enviar-imovel-4-resultados 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-4-resultados-390.png?raw=true) |
| enviar-imovel-5-carregando-a-ficha | ![enviar-imovel-5-carregando-a-ficha 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-5-carregando-a-ficha-1280.png?raw=true) | ![enviar-imovel-5-carregando-a-ficha 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-5-carregando-a-ficha-390.png?raw=true) |
| enviar-imovel-6-ficha | ![enviar-imovel-6-ficha 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-6-ficha-1280.png?raw=true) | ![enviar-imovel-6-ficha 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-6-ficha-390.png?raw=true) |
| enviar-imovel-7-precos | ![enviar-imovel-7-precos 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-7-precos-1280.png?raw=true) | ![enviar-imovel-7-precos 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-7-precos-390.png?raw=true) |
| enviar-imovel-8-link-copiado | ![enviar-imovel-8-link-copiado 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-8-link-copiado-1280.png?raw=true) | ![enviar-imovel-8-link-copiado 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-8-link-copiado-390.png?raw=true) |
| enviar-imovel-9-cliente-pagina | ![enviar-imovel-9-cliente-pagina 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-9-cliente-pagina-1280.png?raw=true) | ![enviar-imovel-9-cliente-pagina 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-9-cliente-pagina-390.png?raw=true) |
| enviar-imovel-10-cliente-preco-e-visita | ![enviar-imovel-10-cliente-preco-e-visita 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-10-cliente-preco-e-visita-1280.png?raw=true) | ![enviar-imovel-10-cliente-preco-e-visita 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-10-cliente-preco-e-visita-390.png?raw=true) |

![enviar-imovel](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-1280.gif?raw=true)

Roteiro: `e2e/roteiros/enviar-imovel.roteiro.ts`.

## O que melhorar

Revisão com dados de exemplo, perfil corretor, em 1280 e 390 px. O mapa do ambiente de teste é um substituto local, então o mapa real não foi revisado. Em ordem de impacto:

1. **O filtro de bairro (e o de cidade) exige acento.** "Manaira" em **Filtros avançados > Bairro** devolve "0 imóveis", mesmo havendo imóveis em Manaíra; a busca do alto da tela ignora acentos. No celular é comum digitar sem acento, e o corretor pode dizer ao cliente que não há opções. Passo 2, 1280 e 390. Causa: `packages/domain/src/imoveis/filtrosImoveis.ts:58-60` usa `ILIKE` sem tirar os acentos. (#206)
2. **O cliente não vê o preço de cara.** Na página pública o preço vem depois das fotos, da descrição e do mapa do bairro: a 1781 px do topo em 390 px (mais de duas telas) e a 986 px em 1280×800. A prévia do link também não traz preço nem quartos, só "apartamento em Manaíra, João Pessoa." (com o tipo em minúscula, como está no banco). Passo 6. Causa: ordem em `apps/web/app/site/imovel/[id]/page.tsx:78-126` e descrição na linha 27. (#208)
3. **Enviar fica escondido e é manual.** **Copiar link** está quase no fim da ficha: a 4087 px do topo em 390 px (quase cinco telas) e a 1582 px em 1280×800. Não há botão de compartilhar nem de WhatsApp: o corretor copia, troca de aplicativo, acha a conversa e cola. Passo 5. Causa: `apps/web/app/components/FichaImovel.tsx:438` (coluna lateral, que no celular vai para o fim) e `LinkPublicoImovel.tsx` (só "Abrir no site" e "Copiar link"). (#209)
4. **Só no fim se descobre que o imóvel não pode ser enviado.** A lista não mostra nem filtra o que está no site. Num imóvel não publicado, a ficha diz que falta habilitar "Publicar no site", mas não diz quem pode: para o corretor que não criou o imóvel a chave está desativada, e não há como pedir a publicação. Passos 3 a 5, 1280 e 390. Causa: `apps/web/app/components/LinkPublicoImovel.tsx`; o pedido de edição recusa visibilidade em `packages/domain/src/solicitacoes/servico.ts`. (#210)
5. **A ficha carrega como uma tela vazia com "Carregando…".** A lista tem um esqueleto parecido com a página pronta; a ficha troca tudo por uma linha de texto e depois o conteúdo aparece de uma vez. Passo 4, 1280 e 390. Causa: não há `loading.tsx` em `apps/web/app/(painel)/imovel/[id]`; vale o genérico `apps/web/app/(painel)/loading.tsx`. (#148)
