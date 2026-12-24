# Cadastrar um contato

## História do usuário

Como corretor, quero cadastrar um cliente assim que ele me procura, para não perder o telefone dele e poder ligá-lo a um imóvel ou contrato depois.

## Passos

1. Abra **Contatos** pelo menu (no celular, pelo botão de menu). Enquanto a lista carrega, aparece o desenho dos cartões.
2. Antes de cadastrar, procure o cliente pelo nome, CPF/CNPJ, telefone ou e-mail. Se não achar, toque em **+ Novo contato**.
3. Preencha **Nome completo** (o único campo obrigatório), e-mail, CPF e telefone. Para empresa, troque **Pessoa** para Jurídica. Há ainda foto, endereço, conta bancária, Pix e documentos.
4. O contato nasce compartilhado com os colegas. Ligue **Contato privado** se só alguns devem vê-lo.
5. Toque em **Salvar contato**. Se algo estiver errado, o aviso aparece no alto e o campo ganha um **!**.
6. Se o telefone, o e-mail ou o CPF/CNPJ já forem de outro contato, o CRM recusa e avisa.
7. Salvo, abre a página do contato, onde se registram atividades e se vinculam imóveis e outras pessoas.

A gestão (administrador e gerente) cadastra pela mesma tela, mas vê todos os contatos, inclusive os privados, e pode mudar o acesso e os dados bancários de qualquer um.

## Mídia

Dados de exemplo.

<!-- MIDIA -->

Roteiro: `e2e/roteiros/cadastrar-contato.roteiro.ts`.

## O que melhorar

Revisão com dados de exemplo, perfil corretor, em 1280 e 390 px, nos temas claro e escuro. O ambiente de teste não acessa a internet, por isso a busca de endereço e de CEP não foi revisada.

1. **Sair do cadastro pela metade apaga tudo, sem perguntar** (passo 3, todas as larguras). Tocar em outro item do menu, em **Voltar aos contatos** ou em **Cancelar**, usar o voltar do navegador ou recarregar a página descarta o que foi digitado. Voltando, o formulário está em branco. No celular, com um formulário longo, um toque errado obriga a começar de novo. Causa: o estado fica só no componente `apps/web/app/components/ContatoEditor.tsx`, sem aviso de saída nem rascunho. (#NOVA-1)
2. **Contato repetido é um beco sem saída** (passo 6). O aviso diz "Já existe um contato com este telefone. Revise o contato existente com a gestão.", mas não mostra qual é nem leva até ele, mesmo quando foi o próprio corretor quem o cadastrou. Ele precisa sair (perdendo o que digitou, item 1) e procurar na lista. Causa: `packages/domain/src/contatos/servico.ts` (`salvarContato`) devolve só a mensagem, que manda sempre à gestão e cita o campo cru ("este cpf", "este email"). (#NOVA-2)
3. **Dados claramente falsos são aceitos** (passo 5). CPF `111.111.111-11`, telefone `(00) 00000-0000` e CEP `123` são salvos sem aviso. O CPF vai para os contratos, e o próximo cadastro que usar o mesmo CPF de enchimento é recusado como repetido. Causa: `apps/web/lib/contato.ts` (`validarContato`) e `packages/domain/src/contatos/servico.ts` só contam os dígitos do CPF e do telefone; o CEP do contato não é conferido. (#NOVA-3)
4. **Foto do celular é recusada** (passo 3). Qualquer arquivo acima de 2 MB recebe "Foto: use JPEG, PNG ou WebP de até 2 MB.", antes do enquadramento, que depois reduziria a foto para 600×800. Fotos de câmera costumam passar de 2 MB, e a tela não oferece como reduzir. Causa: `apps/web/app/components/AnexosNovoContato.tsx` aplica o limite do envio ao arquivo original. (#NOVA-4)
5. **O e-mail fica cortado no celular** (passo 3, 390 px). O campo tem cerca de 110 px, enquanto CPF e RG usam a largura toda: aparece algo como "marina.exemp", e não dá para conferir o endereço. Causa: a grade `.crm-contact-basics` em `apps/web/app/globals.css` deixa a primeira coluna com 110 px e o e-mail cai nela. (#NOVA-5)
6. **Um documento recusado descarta a seleção inteira, sem dizer qual** (passo 3). Escolhendo uma imagem válida e um `.docx` juntos, nenhum entra na lista e o aviso é "Envie até 50 arquivos PDF ou imagens, de até 10 MB cada.". Causa: `DocumentosPendentes` em `apps/web/app/components/AnexosNovoContato.tsx` recusa o lote todo com uma mensagem única. (#NOVA-6)
