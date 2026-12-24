# Encontrar um imóvel e enviar ao cliente

## História do usuário

Como corretor, quero achar no CRM o imóvel que o cliente pediu (por exemplo, um apartamento de 3 quartos para alugar em Manaíra) e enviar a página dele, para que o cliente veja no celular sem precisar de conta.

## Passos

1. Abra **Imóveis** pelo menu. A lista mostra os imóveis disponíveis, com o mapa ao lado (no celular, acima). A etiqueta **No site** marca os que podem ser enviados.
2. Toque em **Filtros avançados**. Escolha a **Finalidade** (Locação), preencha **Bairro**, **Tipo** e **Quartos (mínimo)**, escolha **No site: Sim** e toque em **Aplicar filtros**. A busca no alto da tela também procura por código, bairro, cidade, tipo e finalidade, mas não por número de quartos.
3. Confira os resultados e toque no cartão do imóvel.
4. Na página do imóvel, toque em **Compartilhar**, perto do título. No celular abre o compartilhamento do próprio aparelho; no computador (ou se o aparelho não o oferece), um menu com **WhatsApp** e **Copiar link**. A mensagem leva o título, o bairro, a cidade e o link, sem preço. O mesmo botão está em **Imóvel no site**, ao lado de **Abrir no site**.
5. Só estão no site os imóveis ativos, disponíveis ou em negociação e com "Publicar no site" ligado. Nos demais, **Imóvel no site** diz o que falta e, para quem não pode publicar, a quem pedir.
6. O cliente abre o link sem login: vê os preços ao lado do título (ou "Sob consulta"), fotos, características e bairro (o endereço exato não aparece) e pode tocar em **Tenho interesse** ou **Agendar uma visita**, que abrem o WhatsApp da imobiliária.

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
| enviar-imovel-7-compartilhar | ![enviar-imovel-7-compartilhar 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-7-compartilhar-1280.png?raw=true) | ![enviar-imovel-7-compartilhar 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-7-compartilhar-390.png?raw=true) |
| enviar-imovel-8-link-copiado | ![enviar-imovel-8-link-copiado 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-8-link-copiado-1280.png?raw=true) | ![enviar-imovel-8-link-copiado 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-8-link-copiado-390.png?raw=true) |
| enviar-imovel-9-cliente-pagina | ![enviar-imovel-9-cliente-pagina 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-9-cliente-pagina-1280.png?raw=true) | ![enviar-imovel-9-cliente-pagina 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-9-cliente-pagina-390.png?raw=true) |
| enviar-imovel-10-cliente-preco-e-visita | ![enviar-imovel-10-cliente-preco-e-visita 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-10-cliente-preco-e-visita-1280.png?raw=true) | ![enviar-imovel-10-cliente-preco-e-visita 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-10-cliente-preco-e-visita-390.png?raw=true) |

![enviar-imovel](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/enviar-imovel/enviar-imovel-1280.gif?raw=true)

Roteiro: `e2e/roteiros/enviar-imovel.roteiro.ts`.

## O que melhorar

Revisão com dados de exemplo, perfil corretor, em 1280 e 390 px. O mapa do ambiente de teste é um substituto local, então o mapa real não foi revisado.

1. **A ficha carrega como uma tela vazia com "Carregando…".** A lista tem um esqueleto parecido com a página pronta; a ficha troca tudo por uma linha de texto e depois o conteúdo aparece de uma vez. Passo 3, 1280 e 390. Causa: não há `loading.tsx` em `apps/web/app/(painel)/imovel/[id]`; vale o genérico `apps/web/app/(painel)/loading.tsx`. (#148)
