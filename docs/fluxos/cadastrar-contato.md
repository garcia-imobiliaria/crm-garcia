# Cadastrar um contato

## História do usuário

Como corretor, quero cadastrar um cliente assim que ele me procura, para não perder o telefone dele e poder ligá-lo a um imóvel ou contrato depois.

## Passos

1. Abra **Contatos** pelo menu (no celular, pelo botão de menu). Enquanto a lista carrega, aparece o desenho dos cartões.
2. Antes de cadastrar, procure o cliente pelo nome, CPF/CNPJ, telefone ou e-mail. Se não achar, toque em **+ Novo contato**.
3. Preencha **Nome completo** (o único campo obrigatório), e-mail, CPF e telefone. Para empresa, troque **Pessoa** para Jurídica. Há ainda foto (que você enquadra antes de salvar), endereço, conta bancária, Pix e documentos (PDF ou imagem, até 10 MB cada; o que não for aceito aparece com o motivo).
4. O contato nasce compartilhado com os colegas. Ligue **Contato privado** se só alguns devem vê-lo.
5. Toque em **Salvar contato**. Se algo estiver errado, o aviso aparece no alto e o campo ganha um **!**. CPF e CNPJ são conferidos pelos dígitos, o telefone brasileiro pelo DDD e o CEP pelos 8 números; num contato antigo, só o que você mudar.
6. Se o telefone, o e-mail, o CPF/CNPJ ou o RG já forem de outro contato, o CRM recusa. Quando você pode ver esse contato, o aviso diz o nome dele e **Abrir contato em nova aba** o mostra sem apagar o formulário; senão, procure a gestão.
7. Salvo, abre a página do contato, onde se registram atividades e se vinculam imóveis e outras pessoas.

A gestão (administrador e gerente) cadastra pela mesma tela, mas vê todos os contatos, inclusive os privados, e pode mudar o acesso e os dados bancários de qualquer um.

## Mídia

Dados de exemplo.

| Tela | 1280 px | 390 px |
| --- | --- | --- |
| cadastrar-contato-1-carregando-a-lista | ![cadastrar-contato-1-carregando-a-lista 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-contato/cadastrar-contato-1-carregando-a-lista-1280.png?raw=true) | ![cadastrar-contato-1-carregando-a-lista 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-contato/cadastrar-contato-1-carregando-a-lista-390.png?raw=true) |
| cadastrar-contato-2-lista | ![cadastrar-contato-2-lista 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-contato/cadastrar-contato-2-lista-1280.png?raw=true) | ![cadastrar-contato-2-lista 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-contato/cadastrar-contato-2-lista-390.png?raw=true) |
| cadastrar-contato-3-formulario | ![cadastrar-contato-3-formulario 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-contato/cadastrar-contato-3-formulario-1280.png?raw=true) | ![cadastrar-contato-3-formulario 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-contato/cadastrar-contato-3-formulario-390.png?raw=true) |
| cadastrar-contato-4-falta-o-nome | ![cadastrar-contato-4-falta-o-nome 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-contato/cadastrar-contato-4-falta-o-nome-1280.png?raw=true) | ![cadastrar-contato-4-falta-o-nome 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-contato/cadastrar-contato-4-falta-o-nome-390.png?raw=true) |
| cadastrar-contato-5-dados-preenchidos | ![cadastrar-contato-5-dados-preenchidos 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-contato/cadastrar-contato-5-dados-preenchidos-1280.png?raw=true) | ![cadastrar-contato-5-dados-preenchidos 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-contato/cadastrar-contato-5-dados-preenchidos-390.png?raw=true) |
| cadastrar-contato-6-telefone-repetido | ![cadastrar-contato-6-telefone-repetido 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-contato/cadastrar-contato-6-telefone-repetido-1280.png?raw=true) | ![cadastrar-contato-6-telefone-repetido 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-contato/cadastrar-contato-6-telefone-repetido-390.png?raw=true) |
| cadastrar-contato-7-contato-salvo | ![cadastrar-contato-7-contato-salvo 1280](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-contato/cadastrar-contato-7-contato-salvo-1280.png?raw=true) | ![cadastrar-contato-7-contato-salvo 390](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-contato/cadastrar-contato-7-contato-salvo-390.png?raw=true) |

![cadastrar-contato](https://github.com/garcia-imobiliaria/crm-garcia/blob/midia/fluxos/cadastrar-contato/cadastrar-contato-1280.gif?raw=true)

Roteiro: `e2e/roteiros/cadastrar-contato.roteiro.ts`.

## O que melhorar

Revisão com dados de exemplo, perfil corretor, em 1280 e 390 px, nos temas claro e escuro. O ambiente de teste não acessa a internet, por isso a busca de endereço e de CEP não foi revisada.

1. **Sair do cadastro pela metade apaga tudo, sem perguntar** (passo 3, todas as larguras). Tocar em outro item do menu, em **Voltar aos contatos** ou em **Cancelar**, usar o voltar do navegador ou recarregar a página descarta o que foi digitado. Voltando, o formulário está em branco. No celular, com um formulário longo, um toque errado obriga a começar de novo. Causa: o estado fica só no componente `apps/web/app/components/ContatoEditor.tsx`, sem aviso de saída nem rascunho. (#226)
