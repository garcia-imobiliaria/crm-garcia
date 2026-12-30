# Novidades

O que mudou no CRM, em linguagem simples. A versão atual aparece no menu lateral.

## [Unreleased]

### Painel

- **Exibir preço de venda** e **Exibir preço de locação** agora mostram o que o site faz: ligados, a não ser que alguém esconda o preço.
- O imóvel cadastrado pelo CRM não aparece mais como "Sob consulta" no site sem ninguém ter escolhido isso.
- **Grupo OLX**: as fotos enviadas ao CRM já servem para o portal, e um imóvel com ajustes a fazer não impede mais o arquivo dos outros. O envio continua desligado.
- A página **Grupo OLX** mostra quais imóveis vão para o portal, quais ficam de fora e por quê, se o envio está ligado e quando o portal leu os anúncios pela última vez.
- O **Título da foto** não se perde mais quando você digita outro logo depois de salvar o primeiro.

### Site

- As fotos abrem mais rápido, no tamanho certo para cada tela.
- No celular, os botões **Chamar no WhatsApp** e **Ligar** ficam sempre à mão na página inicial e na página do imóvel.

## [0.12.0] - 2026-12-29

### Painel

- O corretor fica sabendo da decisão: o número em **Minhas solicitações** conta as decisões novas, e a lista mostra quem decidiu, quando e o motivo da recusa.
- Para recusar uma solicitação, a gestão agora escreve o motivo, que o corretor lê.
- As solicitações de alteração e de exclusão têm a mesma aparência, com as abas **Pendentes**, **Aprovadas**, **Recusadas** e **Todas**. O título abre o imóvel.
- Depois de aprovar ou recusar, o painel confirma o que foi feito e o número do menu se atualiza na hora.
- O imóvel mostra quando já há uma solicitação esperando a gestão, antes de você preencher tudo de novo.
- Solicitar a exclusão de um imóvel com contrato é recusado na hora, em vez de só na aprovação.
- **Editar cadastro** mostra o contorno do formulário enquanto carrega.
- Excluir um imóvel encerra as solicitações de alteração que ainda esperavam por ele.
- Ao abrir um contrato, novo ou já salvo, o contorno do formulário aparece enquanto ele carrega.
- As mensagens do contrato dizem só o que falta de cada pessoa, com o nome do campo no formulário. O endereço do cônjuge não é mais pedido.
- O corretor também vê as **Pendências para gerar**. O download continua com a gestão.
- Em um contrato gerado pelo CRM, a caixa para anexar o arquivo assinado agora se chama **Contrato assinado**.
- A locação externa com garantia aceita uma pessoa digitada à mão e a cadastra nos contatos.
- O **Dia de pagamento** não mostra mais uma data anterior ao primeiro vencimento.

## [0.11.0] - 2026-12-28

### Painel

- O contrato confere CPF, CNPJ e telefone de cada participante, cônjuge e testemunha, e mostra em qual campo está o erro. Em branco continua aceito.
- Um contrato antigo com CPF ou CNPJ errado continua editável, mas o Word e o PDF esperam a correção. As versões anteriores abrem como eram.
- Se a internet cair ao salvar um contrato, é só tentar de novo: o painel abre o contrato já salvo, sem repetir contrato, versão nem contatos.
- Quando o contrato é salvo mas o arquivo não vai, o painel avisa e a próxima tentativa envia só o arquivo.
- Ao sair de um contrato ou da **Configuração padrão** sem salvar, o painel pergunta antes de descartar o que foi preenchido.
- Se o imóvel já tem contrato, o aviso diz qual é e abre em outra aba. Se você não tiver acesso a ele, procure a gestão.
- Salvar um contrato sem mudar nada não cria mais uma versão nova.
- **Editar mídia** mostra o título e o contorno da galeria enquanto as fotos carregam.
- Digitar a posição de uma foto e tocar direto em outro botão agora faz as duas coisas.
- Em **Pedidos de alteração**, cada campo aparece com o nome e o valor do formulário. Nas características, o pedido mostra só o que entra e o que sai.
- Depois de salvar um contrato, a lista volta com ele aberto e o aviso **Contrato salvo**, mesmo que o pagamento seja só no mês que vem.
- A lista de locação diz quantos contratos estão fora do mês e tem um botão para mostrá-los.
- O **Estado civil** gravado volta a aparecer ao reabrir um contrato.
- O arquivo anexado continua à vista no contrato depois de uma versão nova, e os **Documentos anteriores** podem ser abertos e baixados.
- O PDF da **Vistoria base** agora abre e pode ser baixado; antes aparecia um erro no lugar dele.
- O navegador agora bloqueia qualquer programa ou imagem de endereço que o CRM não usa. Nada muda no dia a dia.

## [0.10.0] - 2026-12-25

### Painel

- Tocar duas vezes em **Salvar imóvel**, ou tentar de novo quando a internet cai, não cadastra mais o imóvel em dobro. No contato, a segunda tentativa não é mais recusada como repetida.
- Ao sair do cadastro de um imóvel ou de um contato sem salvar, o painel pergunta antes de descartar o que foi preenchido.
- CEP ou UF inválidos são apontados no próprio campo do cadastro do imóvel.
- Ao cadastrar um contato repetido, o aviso diz quem já tem o dado e abre o contato em outra aba, sem perder o que você digitou. Se você não tiver acesso a ele, procure a gestão.
- **CPF**, **CNPJ**, **telefone** e **CEP** digitados errado são apontados antes de salvar. Cadastros antigos continuam podendo ser editados. A ficha cadastral que o cliente preenche faz a mesma conferência.
- A foto do contato pode vir direto do celular, mesmo grande: depois do enquadramento ela é reduzida.
- No celular, o campo **E-mail** do contato ocupa a largura toda.
- Quando a internet cai ao salvar, o aviso agora aparece em português.
- Ao anexar vários documentos, os aceitos entram e cada recusado aparece com o motivo.
- Ao excluir fotos de um imóvel, a confirmação agora abre no meio da tela, onde quer que você esteja na galeria.
- Se uma das fotos escolhidas for recusada, as outras são enviadas e o painel diz qual ficou de fora e por quê. Se a conexão cair, ele diz quais fotos faltam enviar.
- Digitar o título de uma foto e tocar direto em **Definir capa** (ou em outro botão) agora faz as duas coisas.
- Os avisos das fotos aparecem na parte de baixo da tela, sem precisar voltar ao topo.

## [0.9.0] - 2026-12-25

### Painel

- As fotos dos imóveis são guardadas sem os dados que o celular grava nelas, como o local onde foram tiradas.
- O CRM ficou mais protegido: outro site não consegue mais mostrar o painel dentro da página dele.
- A **página do imóvel** já mostra o desenho dela (foto, título e dados) enquanto carrega.
- Em **Contratos**, o título e os botões aparecem na hora; só a lista fica carregando.
- Ao abrir uma página pelo endereço, o carregamento não fica mais escondido atrás do menu lateral.
- Quando a média de preço por m² vem de um só imóvel, o painel agora diz "1 anúncio comparável".

## [0.8.0] - 2026-12-24

### Painel

- Os **Filtros avançados** de Imóveis e do Arquivo agora abrem num painel ao lado da página (no celular, na tela inteira), com o **×** e o botão **Aplicar filtros** sempre à vista.
- Escolher a **Finalidade** nos filtros não apaga mais o que você já preencheu: tudo é aplicado junto em **Aplicar filtros**.
- Pelo teclado, os filtros recebem o foco ao abrir, fecham com **Esc** e devolvem o foco ao botão.
- Os filtros **Bairro** e **Cidade** e a busca por nome em **Contatos** agora funcionam com ou sem acento: "Manaira" acha Manaíra e "Jose" acha José.
- No contrato de locação, a opção **Sem reajuste** saiu, e **Todos** agora explica o que o contrato vai dizer. Contratos já salvos não mudam.
- O perfil **Financeiro** não aparece mais ao criar um usuário, porque ainda não há telas para ele.
- A lista de **Imóveis** marca com **No site** o que já pode ser enviado, e os **Filtros avançados** filtram por isso. Quando um imóvel não está no site, a página dele diz por quê e a quem pedir.
- A página de um imóvel que está no site ganhou o botão **Compartilhar**, perto do título: no celular ele abre o compartilhamento do aparelho; no computador, oferece **WhatsApp** e **Copiar link**.

### Site

- Na página do imóvel, o preço agora aparece ao lado do título, antes das fotos.
- A prévia do link enviado mostra o tipo, os quartos, o bairro e a cidade, sem o preço.

## [0.7.0] - 2026-12-24

### Painel

- No menu lateral, o botão **Aparência** agora reúne o tema e a densidade: escolha **Compacta** para ver listas, tabelas e cartões mais juntos.
- A página **Novidades** agora se lê como um documento: cada versão abre e fecha, e dá para ver só o que mudou no painel ou no site.

## [0.6.3] - 2026-12-24

### Painel

- Tocar em um item do menu enquanto a lista de imóveis ainda carrega agora sempre abre a página escolhida.
- A página **Contatos** abre na hora: o título e os filtros aparecem enquanto a lista carrega, e filtrar, buscar ou trocar de página não recarrega mais a tela inteira.
- Quando uma página não carrega, no painel ou no site, o botão **Tentar novamente** agora busca os dados de novo.
- No contrato de locação, um aviso mostra quando o documento vai sair sem um índice de reajuste definido (**Todos** ou **Sem reajuste**).

### Site

- Quando uma página não carrega, no painel ou no site, o botão **Tentar novamente** agora busca os dados de novo.

## [0.6.2] - 2026-12-24

### Painel

- Quartos, suítes, banheiros e vagas com zero não aparecem mais nos imóveis. Um campo deixado em branco no cadastro conta como zero.
- No cadastro do imóvel, as opções de divulgação estão separadas em **Site**, **Grupo OLX**, **Equipe** e **Placa e exclusividade**.
- Os avisos deixam claro que só o envio ao Grupo OLX está pendente e que as visitas aos anúncios ainda não são medidas.
- Preços e áreas não aparecem mais quebrados em duas linhas.
- A área de exclusão do imóvel explica o que é apagado.
- Na página do contato, empresa não mostra mais campos vazios de pessoa (CPF, RG, estado civil e outros), e pessoa não mostra CNPJ vazio.
- Na página do contato, CPF e CNPJ aparecem com pontos e traço.
- No topo da página do contato, o nome fica ao lado da foto, com os vínculos logo abaixo.

### Site

- Quartos, suítes, banheiros e vagas com zero não aparecem mais nos imóveis. Um campo deixado em branco no cadastro conta como zero.

## [0.6.1] - 2026-12-23

### Painel

- Ao abrir **Imóveis**, a lista não some mais enquanto o mapa carrega, e os mapas não piscam em branco no tema escuro.

## [0.6.0] - 2026-12-23

### Painel

- Novos usuários recebem um convite por e-mail e criam a própria senha. O administrador vê quem ainda não aceitou, e pode reenviar ou cancelar o convite.
- Na página de cada usuário, o administrador pode enviar um link para a pessoa criar uma nova senha.
- No formulário de contrato, os campos de cada linha ficam alinhados e do mesmo tamanho.

### Site

- No site, um endereço que não existe mostra uma página de erro da Garcia, com o menu do site.

## [0.5.0] - 2026-12-23

### Painel

- Na página do contato, crie um link para a própria pessoa completar o cadastro ou para o fiador dela.
- Os links de ficha ainda abertos podem ser copiados de novo, em **Cadastro** e na página do contato. Os criados antes desta versão continuam funcionando, mas não podem ser copiados.
- Na ficha cadastral enviada por link, o cliente digita o CEP e o endereço é preenchido sozinho.

## [0.4.0] - 2026-12-23

### Painel

- O menu lateral pode ser recolhido para mostrar só os ícones (botão no topo do menu ou `Ctrl+B`), e o painel lembra a escolha. No celular, o menu abre pelo botão `☰` no topo e a página começa logo abaixo.
- Na ficha cadastral enviada por link, o cliente é avisado na hora se o e-mail, o telefone, o CPF ou o RG/CNH estiver errado. A profissão não aceita números, e a nacionalidade é uma lista com busca.
- Em **Cadastro**, a data de validade aparece só nos links ainda abertos.
- Quando o envio de uma foto falha, o aviso diz o motivo.
- Ao voltar para **Imóveis**, a lista continua no ponto em que você estava, em vez de recomeçar do início.

## [0.3.1] - 2026-12-23

### Painel

- O CRM volta ao ar em poucos segundos depois de cada atualização.

## [0.3.0] - 2026-12-23

### Painel

- Nova página **Cadastro**: envie um link ao cliente para ele preencher a ficha cadastral e anexar os documentos, e revise o que ele enviou.
- A busca de contatos também encontra pelo CPF ou CNPJ, com ou sem pontos e traço.
- A nacionalidade, no contato e nos contratos, é uma lista com busca que também aceita outro texto.
- No editor de contato, o cônjuge se escolhe entre as pessoas cadastradas ou se cadastra na hora, como nos contratos. Empresas e quem já tem cônjuge não aparecem mais como opção.
- Na tela **Contratos**, a autorização de venda e a ficha de cadastro de locação (locatário ou fiador) podem ser baixadas em Word ou PDF, no seletor **Download de documentos base**.
- Tema escuro no painel: escolha **Sistema**, **Claro** ou **Escuro** no fim do menu lateral. Em **Sistema**, o painel acompanha o modo do seu computador ou celular.
- Logotipo da Garcia renovado no painel e no topo do site.
- A versão do CRM aparece logo abaixo da marca no menu lateral, também no celular.
- Nova página **Usuários**, em **Administração**: o administrador vê toda a equipe, troca o perfil e desativa a conta de quem saiu. Quem é desativado sai do painel na hora; nada do que a pessoa cadastrou é apagado.

### Site

- Logotipo da Garcia renovado no painel e no topo do site.

## [0.2.5] - 2026-12-18

### Painel

- A versão do CRM aparece no menu lateral, com a página **Novidades**.

## [0.2.4] - 2026-12-18

### Painel

- Quem usa leitor de tela ouve o mesmo texto que aparece nos botões e seletores do painel.

## [0.2.3] - 2026-12-17

### Site

- O site público passa a responder só em `garciaimoveis.com.br`, com o mapa do site e a própria página "não encontrada".

## [0.2.2] - 2026-12-17

### Site

- O site público pode ser encontrado no Google e mostra uma prévia ao ser compartilhado no WhatsApp e nas redes sociais.
- Os botões do site continuam legíveis ao passar o mouse, e os botões de contato de **Quem somos** ficam alinhados.
- O botão **Conversar com a Garcia**, em uma busca sem resultados, abre o WhatsApp em outra aba.
- A página do imóvel mostra a área como `474,94 m²`, igual aos cartões.

## [0.2.1] - 2026-12-17

### Painel

- O mapa volta a aparecer no site e no painel.

### Site

- O mapa volta a aparecer no site e no painel.

## [0.2.0] - 2026-12-17

### Painel

- O CRM passa a funcionar no servidor da própria agência, em `crm.garciaimoveis.com.br`, e o site em `garciaimoveis.com.br`.
- Cópias de segurança diárias dos dados, das fotos e dos documentos.
- Ao salvar um contato, as seções abertas na página dele não se fecham mais sozinhas.
- A aba do navegador mostra o logotipo da Garcia.

### Site

- O CRM passa a funcionar no servidor da própria agência, em `crm.garciaimoveis.com.br`, e o site em `garciaimoveis.com.br`.
- A aba do navegador mostra o logotipo da Garcia.
