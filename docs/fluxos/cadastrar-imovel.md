# Cadastrar um imóvel com fotos

## História do usuário

Como corretor, quero cadastrar o imóvel que captei, com as fotos, para poder mostrá-lo aos clientes.

## Passos

1. Em **Imóveis**, toque em **+ Novo imóvel**.
2. Preencha o endereço (logradouro, cidade, bairro, UF e CEP são obrigatórios), os dados gerais, o preço de cada modalidade marcada, a estrutura, os proprietários e a divulgação. Para os outros corretores verem o imóvel, ligue **Compartilhar com outros corretores** (vem desligado).
3. Toque em **Salvar imóvel**. Se faltar algo, o aviso aparece junto do botão. Salvo, abre a página do imóvel.
4. As fotos só entram depois de salvar: toque em **Editar mídia**, abaixo do espaço das fotos.
5. Toque em **Adicionar fotos** e escolha várias de uma vez (JPEG, PNG ou WebP, até 10 MB cada, 60 por imóvel). A primeira é a capa.
6. Se um arquivo for recusado (formato, tamanho, vazio, corrompido ou sem vaga), os outros são enviados, e o aviso na parte de baixo da tela diz o nome de cada um que ficou de fora e o motivo. Se a conexão cair, o envio para e o aviso diz quais fotos faltam.
7. Para trocar a capa, toque em **Definir capa** na foto desejada. A ordem também muda pelo campo **Posição** ou arrastando. Cada foto pode ter um título, salvo ao sair do campo. Para apagar, toque em **Excluir** (ou marque várias e toque em **Excluir selecionadas**) e confirme.

A gestão (administrador e gerente) vê todos os imóveis, compartilhados ou não, e pode mexer nas fotos de qualquer um; o corretor, só nas dos imóveis que cadastrou.

## Mídia

Dados de exemplo. O ambiente de teste não acessa a internet, por isso os mapas aparecem vazios.

| Tela | 1280 px | 390 px |
| --- | --- | --- |
| cadastrar-imovel-1-formulario | ![cadastrar-imovel-1-formulario 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-1-formulario-1280.png?raw=true) | ![cadastrar-imovel-1-formulario 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-1-formulario-390.png?raw=true) |
| cadastrar-imovel-2-falta-o-preco | ![cadastrar-imovel-2-falta-o-preco 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-2-falta-o-preco-1280.png?raw=true) | ![cadastrar-imovel-2-falta-o-preco 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-2-falta-o-preco-390.png?raw=true) |
| cadastrar-imovel-3-imovel-salvo | ![cadastrar-imovel-3-imovel-salvo 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-3-imovel-salvo-1280.png?raw=true) | ![cadastrar-imovel-3-imovel-salvo 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-3-imovel-salvo-390.png?raw=true) |
| cadastrar-imovel-4-abrindo-a-galeria | ![cadastrar-imovel-4-abrindo-a-galeria 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-4-abrindo-a-galeria-1280.png?raw=true) | ![cadastrar-imovel-4-abrindo-a-galeria 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-4-abrindo-a-galeria-390.png?raw=true) |
| cadastrar-imovel-5-tipo-recusado | ![cadastrar-imovel-5-tipo-recusado 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-5-tipo-recusado-1280.png?raw=true) | ![cadastrar-imovel-5-tipo-recusado 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-5-tipo-recusado-390.png?raw=true) |
| cadastrar-imovel-6-envio-interrompido | ![cadastrar-imovel-6-envio-interrompido 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-6-envio-interrompido-1280.png?raw=true) | ![cadastrar-imovel-6-envio-interrompido 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-6-envio-interrompido-390.png?raw=true) |
| cadastrar-imovel-7-galeria | ![cadastrar-imovel-7-galeria 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-7-galeria-1280.png?raw=true) | ![cadastrar-imovel-7-galeria 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-7-galeria-390.png?raw=true) |
| cadastrar-imovel-8-capa-escolhida | ![cadastrar-imovel-8-capa-escolhida 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-8-capa-escolhida-1280.png?raw=true) | ![cadastrar-imovel-8-capa-escolhida 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-8-capa-escolhida-390.png?raw=true) |

![cadastrar-imovel](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-imovel/cadastrar-imovel-1280.gif?raw=true)

Roteiro: `e2e/roteiros/cadastrar-imovel.roteiro.ts`.

## O que melhorar

Revisão com dados de exemplo, perfil corretor, em 1280 e 390 px. O mapa e a busca de endereço não foram revisados.

1. **Tocar duas vezes em "Salvar imóvel" cadastra dois imóveis** (passo 3, todas as larguras). Depois que o imóvel é gravado, o botão volta a ficar ativo enquanto a página do imóvel ainda carrega, e nada indica que deu certo. Com a internet lenta, a pessoa toca de novo e o imóvel fica em dobro (reproduzido atrasando em 3 a 4 segundos a página seguinte). Causa: `salvar` em `apps/web/app/components/ImovelForm.tsx` libera o botão no `finally`, sem esperar a navegação. (#232)
2. **Erro no fim do formulário, campo lá em cima** (passo 3). Com CEP `123`, ao salvar aparece "CEP inválido." junto do botão, mas o campo não é marcado nem a tela vai até ele; no celular ele está mais de 4.000 px acima. Causa: o CEP e a UF só são conferidos no servidor (`packages/domain/src/imoveis/validacaoImovel.ts`), e `ImovelForm.tsx` mostra as mensagens só no rodapé. (#234)
3. **Sair pela metade apaga o cadastro, sem perguntar** (passo 2). Voltar aos imóveis e depois voltar pelo navegador mostra o formulário em branco; aqui são seis seções de trabalho. É o mesmo problema do cadastro de contato. (#226)
4. **"Editar mídia" não reage ao toque** (passo 4). Enquanto a galeria carrega, a página do imóvel continua igual, sem desenho nem "Carregando…". Entra no trabalho de carregamento já aberto. (#148)
