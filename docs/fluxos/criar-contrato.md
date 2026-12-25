# Criar um contrato e gerar o documento

## História do usuário

Como corretor ou gerente, quero criar o contrato de uma locação a partir do imóvel e dos contatos, para gerar o documento, guardar o arquivo assinado e corrigir o que for preciso sem perder as versões anteriores.

## Antes de começar

- **Quem faz o quê:** o corretor prepara os contratos com os imóveis e contatos a que tem acesso, mas não baixa documentos nem exclui. Quem baixa o Word e o PDF é a gestão (gerente ou administrador). Marketing e financeiro não acessam contratos.
- **Cadastre antes:** o imóvel (com o proprietário ligado a ele) e o inquilino nos contatos. Se o contato tiver CPF, sexo, estado civil, profissão e endereço, o formulário já vem preenchido.
- **Modalidades:** em **Contratos**, escolha **Locação**, **Venda** ou **Temporada**. Este guia segue uma locação com caução. A venda tem formulário só para o modelo de herdeiros; a temporada é sempre um contrato externo.

## Passos

1. Abra **Contratos**, depois **Locação**, e toque em **+ Novo contrato**.
2. Escolha a **Garantia** (Fiador, Seguro-fiança ou Caução) e o **Imóvel**. O endereço, o aluguel e o proprietário são preenchidos sozinhos. Só aparecem imóveis sem contrato.
3. Confira o proprietário. O que estiver vazio no contato e você preencher aqui é gravado no contato ao salvar; o que já estava cadastrado não muda.
4. Em **Inquilinos**, toque em **+ Adicionar inquilino** e use **Preencher a partir de um contato**. Com fiador, o grupo **Fiadores** também aparece.
5. Em **Prazo e valores**, informe o início (ou toque em **Hoje**), o condomínio (zero quando não houver) e o valor da caução. O término e o dia de pagamento são sugeridos e podem ser trocados.
6. Toque em **Salvar contrato**. Se faltar algo, nada é gravado: um aviso no topo diz o que falta e os campos ficam marcados com **!**. CPF errado também é marcado no próprio campo. Complete e salve de novo.
7. O CRM volta para a lista. **A lista mostra só quem paga no mês de referência**, e o primeiro pagamento é no mês seguinte ao início. Se o contrato novo não aparecer, ligue **Visualizar fora do mês**.
8. Toque no contrato. Em **Documentos**, a gestão tem **Visualizar**, **Download Word** e **Download PDF** do contrato e, quando há administração, do **Contrato ADM**. O primeiro PDF pode levar alguns segundos.
9. Depois de assinado, escolha o tipo **Contrato** em **Adicionar documento** e toque no botão: o arquivo (PDF ou Word, até 10 MB) é enviado assim que escolhido. Ele passa a ser o documento daquela versão.
10. Para alterar, toque em **Editar**. Na lateral ficam **Baixar Word**, **Visualizar PDF** e o arquivo anexado. O corretor anexa o assinado por aqui, na caixa **Contrato externo**.
11. Cada salvamento com mudança cria uma versão nova. As anteriores continuam em **Histórico de versões**, com o Word e o PDF de cada uma. O arquivo assinado fica ligado à versão em que foi anexado.
12. Um contrato antigo ou incompleto mostra **Pendências para gerar** no lugar dos botões de download. Complete os campos das pessoas citadas, salve e os botões aparecem.

## Outras situações

- **Contrato assinado fora do CRM:** use **+ Contrato externo**, informe imóvel, participantes, valor e datas e anexe o arquivo. O CRM não gera documento para ele. Na locação externa, hoje, uma pessoa digitada à mão é recusada (#251): escolha um contato cadastrado.
- **"Este imóvel já possui um contrato":** cada imóvel tem um contrato ativo. O aviso aparece se outra pessoa criar o contrato enquanto você preenche, e o link **Abrir contrato em nova aba** mostra o que existe sem perder o que você digitou.
- **Sair sem salvar:** com o formulário alterado, o CRM pergunta **Sair sem salvar?** antes de sair.
- **Envio repetido:** se a conexão cair, toque em **Salvar contrato** de novo. O contrato não é criado em dobro.

## Mídia

Dados de exemplo.

| Tela | 1280 px | 390 px |
| --- | --- | --- |
| criar-contrato-01-contratos-de-locacao | ![criar-contrato-01-contratos-de-locacao 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-01-contratos-de-locacao-1280.png?raw=true) | ![criar-contrato-01-contratos-de-locacao 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-01-contratos-de-locacao-390.png?raw=true) |
| criar-contrato-02-garantia-e-imovel | ![criar-contrato-02-garantia-e-imovel 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-02-garantia-e-imovel-1280.png?raw=true) | ![criar-contrato-02-garantia-e-imovel 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-02-garantia-e-imovel-390.png?raw=true) |
| criar-contrato-03-proprietaria-do-imovel | ![criar-contrato-03-proprietaria-do-imovel 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-03-proprietaria-do-imovel-1280.png?raw=true) | ![criar-contrato-03-proprietaria-do-imovel 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-03-proprietaria-do-imovel-390.png?raw=true) |
| criar-contrato-04-inquilino-dos-contatos | ![criar-contrato-04-inquilino-dos-contatos 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-04-inquilino-dos-contatos-1280.png?raw=true) | ![criar-contrato-04-inquilino-dos-contatos 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-04-inquilino-dos-contatos-390.png?raw=true) |
| criar-contrato-05-prazo-e-valores | ![criar-contrato-05-prazo-e-valores 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-05-prazo-e-valores-1280.png?raw=true) | ![criar-contrato-05-prazo-e-valores 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-05-prazo-e-valores-390.png?raw=true) |
| criar-contrato-06-o-que-falta | ![criar-contrato-06-o-que-falta 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-06-o-que-falta-1280.png?raw=true) | ![criar-contrato-06-o-que-falta 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-06-o-que-falta-390.png?raw=true) |
| criar-contrato-07-salvo-mas-fora-do-mes | ![criar-contrato-07-salvo-mas-fora-do-mes 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-07-salvo-mas-fora-do-mes-1280.png?raw=true) | ![criar-contrato-07-salvo-mas-fora-do-mes 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-07-salvo-mas-fora-do-mes-390.png?raw=true) |
| criar-contrato-08-documentos-gerados | ![criar-contrato-08-documentos-gerados 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-08-documentos-gerados-1280.png?raw=true) | ![criar-contrato-08-documentos-gerados 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-08-documentos-gerados-390.png?raw=true) |
| criar-contrato-09-assinado-anexado | ![criar-contrato-09-assinado-anexado 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-09-assinado-anexado-1280.png?raw=true) | ![criar-contrato-09-assinado-anexado 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-09-assinado-anexado-390.png?raw=true) |
| criar-contrato-10-baixar-word-e-pdf | ![criar-contrato-10-baixar-word-e-pdf 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-10-baixar-word-e-pdf-1280.png?raw=true) | ![criar-contrato-10-baixar-word-e-pdf 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-10-baixar-word-e-pdf-390.png?raw=true) |
| criar-contrato-11-versoes | ![criar-contrato-11-versoes 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-11-versoes-1280.png?raw=true) | ![criar-contrato-11-versoes 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-11-versoes-390.png?raw=true) |
| criar-contrato-12-pendencias-para-gerar | ![criar-contrato-12-pendencias-para-gerar 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-12-pendencias-para-gerar-1280.png?raw=true) | ![criar-contrato-12-pendencias-para-gerar 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-12-pendencias-para-gerar-390.png?raw=true) |

![criar-contrato](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/criar-contrato/criar-contrato-1280.gif?raw=true)

Roteiro: `e2e/roteiros/criar-contrato.roteiro.ts`.

## O que melhorar

Revisão com dados de exemplo, perfis gerente e corretor, em 1280 e 390 px, no tema claro. Em ordem de importância:

1. **O contrato recém-salvo some da lista.** A lista de locação abre no mês atual e só mostra quem paga nele; como o primeiro pagamento é no mês seguinte, o contrato novo não aparece e não há mensagem de que foi salvo. A pessoa pode achar que perdeu o trabalho. Sugestão: voltar com o contrato selecionado e avisar "Contrato salvo". (#264)
2. **O estado civil aparece vazio ao reabrir o contrato.** Acontece com mulheres ("solteira", "casada") e com "união estável": o campo mostra "Selecione", embora o dado esteja gravado. Quem tentar consertar pode escolher a opção errada. (#265)
3. **O contrato assinado sai de vista depois de qualquer alteração.** O cartão volta a mostrar o documento gerado, sem avisar que existe um assinado, e **Documentos anteriores** só oferece **Excluir**, sem abrir nem baixar (a leitura fica no **Histórico**, no fim da tela). (#266)
4. **"+ Novo contrato" e "Editar" não mostram que estão carregando.** Com o servidor lento, a tela fica igual por alguns instantes. Depois de escolher o imóvel, o botão de salvar mostra "Processando…" enquanto os dados ainda estão sendo buscados. (#267)
5. **"Dia de pagamento" mostra uma data do mês atual**, mesmo antes de a locação começar (início em 01/01/2027 aparece como 01/12/2026). (#268)
6. **Mensagens difíceis de entender.** "Complete profissao de…" (sem acento); a pendência "Complete nome, tratamento, documento, endereço e representante quando PJ" não diz qual deles falta. (#269)
7. **Textos sobre quem pode baixar e anexar.** O corretor lê "Downloads disponíveis para anexo gestão.", não vê as **Pendências para gerar** e só consegue anexar o assinado pela caixa chamada **Contrato externo**. (#270)
8. **A locação externa recusa uma pessoa digitada à mão.** (#251)
