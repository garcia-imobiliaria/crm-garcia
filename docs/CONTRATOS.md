# Contratos

Menu **Contratos**: locação, venda e temporada. Trazido da `main` (Hermano Neto, 10 a 14/10/2026) e reescrito em TypeScript; este texto descreve o que existe em `dev`.

## O que cada modalidade faz

| Modalidade | Como o contrato nasce                                                                                                                                                      |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Locação    | Formulário. A garantia (Fiador, Seguro-fiança LOFT ou Caução) é o primeiro campo e escolhe o modelo Word e a cláusula. Word e PDF saem do modelo original da Garcia.         |
| Venda      | Formulário do modelo de **herdeiros** (espólio, sinal, saldo, comissão, contas, divisão entre vendedores, posse). Outros casos de venda entram como contrato externo.        |
| Temporada  | Somente contrato externo: título, imóvel, participantes, valor, datas e o arquivo (PDF ou Word, até 10 MB) assinado fora do CRM.                                           |

Contrato externo existe nas três modalidades. Cada imóvel tem no máximo **um contrato ativo**; excluir o contrato libera o imóvel e preserva versões e anexos. Na locação externa com garantia, uma pessoa digitada à mão é aceita e vira contato privado ao salvar; nas outras externas, os participantes vêm dos contatos.

## Regras

- **Participantes** vêm dos contatos. O que o contato já tem é preservado; só os campos **vazios** (nacionalidade, estado civil, profissão, RG, órgão expedidor, CPF/CNPJ, telefone, e-mail, sexo) são completados ao salvar, com registro no histórico do contato. Se o CPF, CNPJ, RG, telefone ou e-mail informado já pertence a outro contato, o contrato não é salvo (409) e a mensagem diz de quem é o dado, para selecionar o contato certo. O contrato guarda a sua própria cópia dos dados.
- **Cônjuge**: cada pessoa tem um único cônjuge (restrição no banco, vale com gravações simultâneas). Incluí-lo no contrato grava o vínculo nos dois contatos. Cônjuge assina ao lado e não tem papel próprio; pessoa jurídica não tem cônjuge (informa-se o representante).
- **Tratamento** (masculino/feminino) vem do sexo do contato e define a concordância ("locador", "locadora", "locadores", "às locatárias"). Nunca é deduzido do nome. Nacionalidade e estado civil acompanham o tratamento.
- **Valores e datas** são gerados com número e extenso (centavos inteiros, sem ponto flutuante); o prazo é contado em meses de calendário completos mais dias restantes (29/02/2024 a 01/03/2025 = 12 meses e 1 dia). Valores, datas e durações saem em negrito.
- **Datas**: DD/MM/AAAA; o término sugerido é o início mais o prazo padrão. Na locação informa-se o **dia de pagamento** (1 a 31), não uma data de vencimento: o primeiro vencimento é esse dia no mês seguinte ao início (no último dia do mês quando ele é mais curto) e deve cair dentro do período.
- **Versões**: cada gravação que muda algo cria uma versão completa; salvar de novo o mesmo conteúdo não cria outra. Word e PDF são sempre gerados da versão. Salvar alterações com a tela desatualizada é recusado (409). Rascunhos podem ficar sem endereço, datas ou participantes; a geração lista as pendências, só o que falta de cada pessoa. O corretor também as vê; o download é da gestão.
- **CPF, CNPJ e telefone**: um número novo ou alterado que não passa na conferência é recusado (400) no campo da pessoa, do cônjuge ou da testemunha; vazio é aceito. O número errado que a versão salva já tinha continua aceito para o contrato antigo seguir editável, não é copiado para o contato e, se for CPF ou CNPJ, vira pendência: o Word e o PDF da versão atual esperam a correção. As versões anteriores abrem como eram, e o contrato externo não tem essa pendência.
- **Envio repetido**: o formulário escolhe o id do contrato novo. Se a conexão cair e a pessoa tentar de novo, o `POST` repetido devolve o contrato já salvo (200, `repetido`), e as pessoas que o primeiro envio cadastrou como contato são reconhecidas pelo nome e pelo documento. Se só o arquivo não foi, a nova tentativa envia só o arquivo. Um imóvel que já tem contrato é recusado (409) com o nome e o link do contrato, se a pessoa puder vê-lo.
- **Configuração padrão** (administrador e gerente): índice de reajuste, prazo, multa por atraso, juros, multa rescisória e as três cláusulas de garantia. Cada versão guarda cópia do que usou. Marcadores nas cláusulas: `{garantia_valor}`, `{garantia_descricao}`, `{fiadores}`. Com "Todos" o parágrafo do modelo é mantido: vale qualquer índice ou a livre negociação, como o proprietário acordar com o inquilino. "Sem reajuste" deixou de existir (24/12/2026); contratos antigos continuam abrindo, e uma nova versão pede outro índice.
- **Download do contrato base** (administrador e gerente): o modelo Word com campos descritivos em maiúsculas e vermelho, sem dados de cadastros e sem metadados de autoria.
- **Anexos**: PDF ou DOCX, até 10 MB e 20 por contrato. DOCX com macros, objetos incorporados ou caminhos suspeitos é recusado. Os arquivos ficam no banco, ligados à versão corrente.

## Administração (locação)

Contratos de locação, gerados ou externos, podem sair **com administração** (`com_administracao`, marcado por padrão nos dois formulários de locação). Venda e temporada recusam a opção.

- **Retrato imutável:** ao salvar, o servidor captura em `administracao`, dentro da versão, os proprietários e cônjuges, os dados bancários para repasse, endereço do imóvel, aluguel, uso e data de assinatura. O que vem do navegador nesse campo é ignorado. O download nunca consulta os dados bancários atuais do contato: salvar outra versão gera outro retrato, e as versões antigas não mudam.
- **Contrato externo:** os proprietários, o cônjuge vinculado e o endereço vêm dos cadastros; a assinatura é a data local do dia; o uso remete ao contrato de locação anexado.
- **Modelo:** `packages/domain/modelos/contratos/administracao.docx`, o modelo da Garcia (`packages/domain/src/contratos/administracaoContrato.ts`). Só os campos do corpo são preenchidos; os blocos de assinatura se repetem para cada proprietário e cônjuge a mais. As cláusulas de 50% de intermediação e 10% de administração ficam como no original, mesmo quando o contrato tem valor de administração negociado (ver "Ajustes de gestão de contratos"); como refletir esse valor no documento ainda não foi decidido.
- **Repasse:** o método de repasse é preferência do contato (`dados_bancarios.repasse_metodo`: transferência, Pix, dinheiro, cheque ou boleto; transferência quando vazio), editável por quem já gerencia os dados bancários dele, e não é escolhido no contrato. Cada versão captura o método e os dados de cada proprietário; mudanças posteriores no contato não reescrevem versões antigas. O percentual de cada proprietário vem de `imovel_proprietarios.percentual`, como cadastrado no imóvel.
- **Documento:** a qualificação traz nome, nacionalidade, estado civil, profissão, endereço, telefone e documento de cada proprietário, em blocos separados; os rótulos ficam em texto normal e os valores em negrito. O repasse começa por "Nome - percentual%" e a forma de repasse; Pix mostra só a chave, transferência mostra banco, agência e conta. Local e data saem por extenso ("20 de maio de 2026."), à direita, e as assinaturas usam os blocos do contrato de locação, com "Testemunhas:".
- **Minuta:** o download da administração é uma minuta: dados de identificação que faltam bloqueiam com a mensagem do que corrigir, mas dados de repasse e o percentual que faltam saem como campos `[ASSIM]` em vermelho para completar no Word. O rascunho e o contrato principal continuam.
- **Download:** o mesmo endereço do contrato com `?tipo=administracao` (e `&versao=N`), em Word ou PDF. O modelo base da administração (`/api/contratos/modelo-base?modalidade=locacao&tipo=administracao`) preserva o layout do original e troca os campos por marcadores vermelhos, sem consultar contatos ou imóveis. Arquivo externo só em PDF não oferece Word.
- **Sigilo:** só a gestão baixa a administração e recebe o retrato; para o corretor a resposta traz `administracao: null`. Cada participante do retrato passa pela verificação de acesso a contatos.

## Permissões

| Perfil                  | Faz                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| Administrador e gerente | Tudo: ver todos, criar, editar, excluir, baixar Word e PDF, configurar, baixar modelos base.                  |
| Corretor                | Prepara os próprios contratos, com os imóveis e contatos a que tem acesso. Não baixa, não exclui, não configura. |
| Marketing e financeiro  | Sem acesso.                                                                                                   |

## PDF

O PDF é convertido do Word pelo **LibreOffice** (`soffice --headless`), localmente: nenhum documento sai do servidor. Uma conversão por vez, com cache dos últimos 20 resultados; a primeira pode levar alguns segundos. `LIBREOFFICE_BIN` indica outro executável.

- Desenvolvimento e CI: `sudo apt install libreoffice-writer-nogui libreoffice-calc-nogui fonts-liberation poppler-utils` (sem o LibreOffice o PDF responde 503 com mensagem em português e o Word continua funcionando; `poppler-utils` traz o `pdftotext` usado pelo teste de PDF).
- Testes de pilha e e2e usam um `soffice` de mentira (`apps/api/test/support/soffice-falso.sh`). O teste de integração `contratosPdfLibreOffice.test.ts` converte com o LibreOffice real e confere o texto do PDF de cada modalidade e garantia.
- A imagem de produção da API (`deploy/api.Dockerfile`) instala o LibreOffice e as fontes; os modelos (`packages/domain/modelos/`) entram no contexto de build. Medida em 2026-10-15: 801 MB (antes 273 MB).
- A diagramação do LibreOffice é próxima da do Word, mas não idêntica: conferir um PDF de cada modelo.

## Arquivos

- Modelos: `packages/domain/modelos/contratos/` (`fiador.docx`, `seguro.docx`, `venda.docx` e o texto de cada parágrafo em `*.json`, usado para localizar o que substituir pela posição; `administracao.docx` é preenchido pelos campos do corpo, sem `.json`).
- Preenchimento do Word: `packages/domain/src/contratos/preenchimentoDocx.ts`; texto de cada modelo: `minutaLocacao.ts`, `minutaVenda.ts`, `modeloBaseContrato.ts`.
- Migração `020_contratos.sql`.

## Diferenças em relação à `main`

- Não há prévia ao vivo, como na `main`.
- Sem Microsoft Word, PowerShell nem `docx`/`pdfkit`: as minutas antigas (`modelo_original` 0 e 1) e os geradores de texto próprio foram descartados, pois não há dados reais a preservar.
- Descartada a coluna `endereco_completo` do contato: o contato já guarda o endereço em partes e o contrato guarda sua cópia.
- As migrações 018 a 021 da `main` viraram uma só (`020`), junto com a restrição de cônjuge e a de um contrato por imóvel.
- A exclusão pede a versão na URL (`DELETE /api/contratos/:id?versao=N`).


## Ajustes de gestão de contratos (23/10/2026)

- Voltar da edição mantém o contrato selecionado no painel.
- A administração permite um valor negociado em reais, independente do percentual de referência (10% por padrão). O valor explícito, inclusive zero, prevalece no resumo; os metadados importados são preservados.
- A previsão mensal separa aluguel de terceiros, administração e imóveis próprios. O total da Garcia é administração + próprios; próprios não integram aluguel nem administração.
- O botão Adicionar documento abre o seletor e envia o arquivo escolhido automaticamente, na categoria selecionada. Substituições mantêm os anteriores no histórico.
- Gerentes e administradores podem excluir um anexo após confirmação. A exclusão remove somente o arquivo escolhido; se existir um anterior na categoria, ele volta a ser apresentado. A rota exige confirmação e serializa a operação com anexações do mesmo contrato.
- Os modelos Word base ficam na área Documentos. Vistoria base mantém Excel e visualização em PDF; entrada e saída usam os arquivos anexados.
- O formulário de venda usa cartões numerados e participantes expansíveis, com inclusão individual de vendedor/comprador e preenchimento do cônjuge cadastrado.

O modelo base é escolhido no select “Contrato base”, com botão “Download” ao lado, dentro de Documentos. A seleção fica no fluxo do card, sem painel flutuante.
