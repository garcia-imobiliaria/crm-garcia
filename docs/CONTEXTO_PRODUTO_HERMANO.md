# Contexto de produto do CRM Garcia — decisões de Hermano

Compilado em 30/10/2026 para Nivaldo e seu agente. Registra o negócio e as decisões, não certifica que tudo esteja implementado. Dados reais de clientes foram omitidos.

## Fontes e convenções

- **[CONFIRMADO]**: pedido ou resposta explícita de Hermano; confirma intenção, não entrega nem validade jurídica.
- **[HIPÓTESE]**: proposta do agente, interpretação ou ponto sem confirmação suficiente.
- **[CONFLITO]**: divergência documental identificada, com a referência correspondente. Mudanças claras entre conversas são descritas como decisões substituídas.
- Datas são das mensagens em horário de Brasília, pois as sessões duram várias semanas.
- **S1**: sessão principal, `~/.codex/sessions/2026/09/24/rollout-2026-09-24T23-28-11-01a0d664-4961-72a2-acb3-b856e15ee081.jsonl`.
- **S2**: ajustes de contratos, `~/.codex/sessions/2026/10/12/rollout-2026-10-12T11-54-39-01a1309b-ce93-7cf1-8769-8ed659254e1a.jsonl`.
- Foram consideradas mensagens de usuário, respostas do agente e textos colados enviados em 27 e 29/09. Sessões automáticas de revisão de permissões, que repetem conversas, não foram tratadas como novas decisões.
- Comparação em `docs/`: `ESCOPO.md`, `CONTRATOS.md`, `PENDENCIAS.md`, `VITRINE_PUBLICA.md`, `DOCUMENTOS_CONTATOS.md`, `CONTATOS_COMPLETOS.md`, `imoveis-proprios.md`, `vistorias.md`, `INTEGRACAO_GRUPO_OLX.md` e `ENTREGA_FECHAMENTO_2026-09-28.md`. Não foi encontrado `contratos-administracao.md` separado; o tema está em `CONTRATOS.md`.
- Não houve auditoria funcional do código nesta compilação. Informação encontrada apenas na documentação não foi promovida a decisão do usuário.

## 1. Escritório, responsabilidades e rotina

- **[CONFIRMADO] Escopo inicial.** Uma imobiliária, com venda e locação, usados e lançamentos, atendendo à Paraíba; uma versão simplificada para familiares com imóveis próprios ficou como possibilidade futura. **Fonte: S1, 24/09/2026.**
- **[CONFIRMADO] Operação anterior.** O financeiro era feito em Excel e o Imobzi encaminhava anúncios aos portais. Não há relato suficiente para reconstruir toda a rotina diária de cobrança, conciliação e atendimento por WhatsApp. **Fontes: S1, 24/09 e 07/10/2026.**
- **[CONFIRMADO] Distribuição manual.** Uma secretária atuando como gerente decide qual corretor atende cada lead. Não foi exigida distribuição automática. **Fonte: S1, 24/09/2026.**
- **[CONFIRMADO] Gestão.** Administrador tem acesso amplo, gerente quase equivalente, com diferenças ainda a detalhar; gestão aprova solicitações e movimenta o funil. Corretor recebe as informações das movimentações. **Fonte: S1, 24/09/2026.**
- **[CONFIRMADO] Corretor.** Consulta o que lhe é permitido, cria e edita seus imóveis; alteração de imóvel de terceiro precisa de aprovação. Exclusão solicitada por corretor, inclusive de seus registros, depende de aprovação da gestão, com opção de aprovar/negar. **Fonte: S1, 24/09/2026.**
- **[CONFIRMADO] Visibilidade.** Corretor pode escolher a visibilidade de seus cadastros, mas a gestão pode intervir. Publicação para clientes não se confunde com acesso de outros corretores. **Fonte: S1, 24/09/2026; distinção reforçada pelo agente na mesma data.**
- **[CONFIRMADO] Marketing.** Cuida de mídia e portais, sem criar/excluir imóveis ou contratos; inicialmente esse trabalho é realizado pela própria gestão. **Fonte: S1, 24/09/2026.**
- **[HIPÓTESE] Financeiro como perfil.** O agente encontrou esse perfil no projeto, mas não foi localizada uma definição de Hermano igualmente detalhada sobre tarefas e permissões. `ESCOPO.md` o menciona, enquanto `CONTATOS_COMPLETOS.md` e `CONTRATOS.md` restringem acesso a esses módulos: a matriz precisa ser confirmada. **Fonte: resposta do agente em S1, 24/09/2026; documentos citados.**
- **[CONFIRMADO] Papel e trabalho externo.** Contratos podem precisar de conclusão fora do CRM, e vistorias desta etapa são fichas para preencher durante a visita. O sistema deve reduzir redigitação e organizar resultados, sem obrigar toda a operação a ocorrer digitalmente nele. **Fontes: S1, 10 e 19/10/2026.**

## 2. Contatos, identidade e documentos pessoais

- **[CONFIRMADO] Uma identidade, vários papéis.** O mesmo contato pode ter vários vínculos sem duplicação por mudança de papel; contato PF/PJ não é necessariamente usuário com login. Proprietário, lead, inquilino e afins resultam da origem e dos vínculos, sem seleção manual de “Relação com a imobiliária”. **Fontes: S1, 24 e 29/09, 09–10/10/2026.**
- **[CONFIRMADO] Duplicidade.** Impedir contato com telefone, e-mail, CPF ou RG já cadastrado. A regra não definiu exceções para telefone familiar, e-mail compartilhado ou documento ausente. **Fonte: S1, 02/10/2026.**
- **[CONFIRMADO] Qualificação.** Cadastrar nome completo/identificação da PJ, CPF/CNPJ, RG, sexo, nacionalidade, estado civil, profissão, endereço, foto e vários telefones. RG e órgão expedidor são distintos, e ausência de RG não deve obrigar órgão expedidor. **Fontes: S1, 09–11/10/2026.**
- **[CONFIRMADO] Formatação.** País do telefone começa em Brasil, com bandeira/DDI e máscara apropriada; CPF/CNPJ e Pix seguem seus formatos. CEP preenche os dados disponíveis, e endereço sugerido precisa ser escolhido por clique ou Enter, mesmo quando colado completo. **Fontes: S1, 09–10/10/2026.**
- **[CONFIRMADO] Relações pessoais.** Permitir vários vínculos familiares, pessoais e empresariais, selecionando tipo e depois contato. Retirar o vínculo de um lado também retira do outro. **Fonte: S1, 09/10/2026.**
- **[CONFIRMADO] Cônjuge único.** Não permitir mais de um cônjuge por pessoa e não oferecer quem já está vinculado como cônjuge de outra. É a regra de cadastro solicitada, não uma conclusão jurídica sobre todas as situações familiares. **Fonte: S1, 10/10/2026.**
- **[CONFIRMADO] Banco e Pix.** São seções separadas; conta inclui banco pesquisável, agência, conta e tipo corrente/poupança. Pix oferece celular, e-mail, chave aleatória, CPF/CNPJ, com CPF/CNPJ inicialmente selecionado. **Fontes: S1, 09–10/10/2026.**
- **[CONFIRMADO] Privacidade.** Deve ser possível tornar contato privado e selecionar/remover quem o visualiza. Hermano reportou que essa seleção precisava efetivamente controlar acesso. **Fontes: S1, 09–10/10/2026.**
- **[HIPÓTESE] Exceções de acesso.** Exceções para criador/gestão, ocultação bancária e padrões diferentes entre cadastro manual/importação constam em `CONTATOS_COMPLETOS.md`, mas não foram confirmadas com esse detalhamento nas conversas. Validar antes de tratá-las como política final. **Fonte: contexto de S1, 09–10/10/2026; documento citado.**
- **[CONFIRMADO] Anexos pessoais.** Criação e edição aceitam documentos/imagens, como identidade e comprovantes, com categoria simples, download, visualização e exclusão confirmada. A inclusão foi inicialmente só na edição e depois ampliada à criação. **Fonte: S1, 09/10/2026.**
- **[CONFIRMADO] Retenção pedida.** Excluir documentos após 45 dias sem vínculo com imóvel e manter enquanto houver vínculo. Retirar finalidade, base legal, justificativa e revisão de guarda da interface não equivale a validar conformidade LGPD. **Fonte: S1, 09/10/2026.**
- **[HIPÓTESE] Contagem da retenção.** Reinício do prazo, vínculos encerrados e cópias não foram detalhados pelo usuário como em `DOCUMENTOS_CONTATOS.md`. Não estender os 45 dias automaticamente a contratos, vistorias ou Arquivo histórico. **Fonte: S1, 09/10/2026; comparação documental.**
- **[CONFIRMADO] Consulta.** Contatos usam cartões compactos em duas colunas e ficha lateral sem navegar para outra página. A ficha organiza informações, documentos, imóveis, vínculos pessoais/empresas e histórico. **Fonte: S1, 10/10/2026.**

## 3. Imóveis, propriedade e captação

- **[CONFIRMADO] Múltiplos responsáveis.** Imóvel pode ter vários proprietários e corretores/captadores ligados aos contatos. Participações começam divididas igualmente e podem ser ajustadas; cônjuge pertence ao contato. **Fonte: S1, texto de 29/09/2026.**
- **[CONFIRMADO] Exclusividade única.** A divisão inicial entre exclusividade de captação e venda foi substituída por um único campo “Exclusividade”. Não reintroduzir dois controles com base no escopo anterior. **Fontes: S1, 24 e 29/09/2026.**
- **[CONFIRMADO] [CONFLITO] Área comum.** Hermano pediu trocar “do condomínio” por “Área comum” e retirar a pergunta explícita de pertencer a condomínio, mostrando opções conforme tipo/uso. `ESCOPO.md`, em “Características estruturadas e condomínio”, e trechos de `PENDENCIAS.md` ainda exigem vínculo explícito com condomínio. **Fonte: S1, texto de 29/09/2026.** **Alinhado em 02/11/2026:** o código já segue a decisão (categoria "Área Comum", sem pergunta de condomínio no formulário) e o `ESCOPO.md` foi corrigido.
- **[CONFIRMADO] Visitas e chaves.** Informar acompanhamento por corretor, horários e onde estão as chaves, com responsável quando aplicável. Notas internas são privadas. **Fonte: S1, texto de 27/09/2026.**
- **[CONFIRMADO] Documentos contextuais.** Termos, ficha, contrato, inteiro teor, overlay e outros aparecem conforme a situação; não exigir contrato antes do fechamento nem documento de locação em venda. “Outros” serve aos anexos existentes. **Fontes: S1, 27 e 29/09/2026.**
- **[CONFIRMADO] Qualidade e destaque.** Fotos, endereço, características e valores ajudam a avaliar completude, respeitando o tipo de imóvel. Destaques pagos devem respeitar cotas e avisar quando excedidas. **Fontes: S1, 25 e 27/09/2026.**
- **[CONFIRMADO] Imobzi.** Importar o máximo possível do acervo, incluindo imóveis/características, depois ampliando para todos os dados disponíveis. Isso não é autorização permanente para apagar cadastros locais ou publicar automaticamente tudo que foi importado. **Fontes: S1, 15–16/10/2026.**

## 4. Arquivo: histórico de negócios e mercado

- **[CONFIRMADO] Finalidade.** Arquivo é a memória dos imóveis negociados e referência de mercado por região. Não é pasta de anexos, lixeira nem lista de imóveis disponíveis. **Fonte: S1, 24/09/2026.**
- **[CONFIRMADO] Alimentação automática.** Vendas e locações concluídas pela imobiliária entram no Arquivo; disponíveis/em negociação não entram apenas por esses estados. Relacionar o evento ao imóvel correspondente quando existir cadastro. **Fonte: S1, 24/09/2026.**
- **[CONFIRMADO] Mercado externo.** Permitir registrar manualmente negócios conhecidos de terceiros/corretores/concorrentes. Um imóvel pode ter eventos históricos diferentes em vários anos. **Fonte: S1, 24/09/2026.**
- **[CONFIRMADO] Inativo não é fechamento.** Retirada do proprietário ou saída dos portais não comprova negócio pela Garcia e não cria evento automaticamente. Hermano mencionou aproveitar inativos como referência de m² sem equipará-los a negócios confirmados. **Fonte: S1, 24/09/2026.**
- **[CONFIRMADO] Preço efetivo.** Para venda concluída, usar valor de fechamento no m², não preço anunciado. A expectativa do vendedor não deve ser tratada como preço efetivamente negociado. **Fonte: S1, texto de 29/09/2026.**
- **[HIPÓTESE] Indicadores separados.** O agente sugeriu separar anunciado/inativo de confirmado e também venda de aluguel. Fórmula completa e filtros estatísticos não foram confirmados. **Fonte: resposta do agente em S1, 24/09/2026.**
- **[CONFIRMADO] Registro manual.** Permitir cadastro histórico com bairro, cidade e UF, sem exigir rua/número completos. O cadastro deve favorecer registro de imóvel no Arquivo. **Fontes: S1, 27/09 e 02/10/2026.**
- **[CONFIRMADO] Preservar o passado.** A ficha é de consulta, sem edição livre de características históricas. Ao retirar/reabrir imóvel do Arquivo, preservar o original e criar ou reabrir cadastro editável, conforme confirmação expressa. **Fonte: S1, 02/10/2026.**
- **[CONFIRMADO] Período padrão.** Tela semelhante à de imóveis, com últimos cinco anos por padrão e filtro de período personalizado, um ano ou histórico inteiro. **Fonte: S1, 07/10/2026.**
- **[HIPÓTESE] Acesso.** O agente informou fechamento pela gestão; `ENTREGA_FECHAMENTO_2026-09-28.md` descreve consulta do histórico da ficha pela gestão e corretor criador. Não foi localizada confirmação completa sobre consulta de todo o Arquivo, cadastro externo, correção ou exportação. **Fonte: resposta em S1, 28/09/2026; documento citado.**
- **[HIPÓTESE] Confirmação de fechamento.** O agente relatou confirmação de modalidade/data/valor, mudança de status e preservação do preço anunciado, evitando duplicidade. Bloqueios por data futura ou cadastro desatualizado estão no documento de entrega, mas não foram aprovados individualmente por Hermano como regras definitivas. **Fonte: resposta em S1, 28/09/2026; `ENTREGA_FECHAMENTO_2026-09-28.md`.**


## 5. Contratos — fluxo principal, em ordem

### 5.1 Escolher modalidade, garantia e imóvel

1. **[CONFIRMADO] Preparar sem abrir Word.** Selecionar imóvel e pessoas, preencher dados e obter Word/PDF; o CRM prepara uma base, pois nem todo contrato será finalizado nele. Permitir anexar documento concluído fora do sistema. **Fonte: S1, 10/10/2026.**
2. **[CONFIRMADO] Modalidades.** Separar locação, venda e temporada, inclusive no retorno após salvar. Temporada, por enquanto, aceita somente contratos externos, sem adaptar cláusulas residenciais por iniciativa do agente. **Fonte: S1, 11/10/2026, incluindo confirmação expressa.**
3. **[CONFIRMADO] Garantia primeiro.** Na locação, escolher fiador, seguro-fiança ou caução antes dos demais dados, pois isso determina cláusula e informações necessárias. Hermano confirmou a cláusula LOFT enviada para a opção seguro-fiança e dispensou exibir o texto técnico da garantia como campo redundante no cadastro. **Fontes: S1, 10–11/10/2026.**
4. **[CONFIRMADO] Contrato ativo.** Não permitir dois contratos ativos no mesmo imóvel; excluir contrato exige confirmação. Exceções por modalidade, data futura ou unidades internas não foram detalhadas. **Fonte: S2, 13/10/2026.**
5. **[CONFIRMADO] Proprietários automáticos.** Selecionado o imóvel, puxar os proprietários cadastrados e seus cônjuges quando houver. Não obrigar redigitação de vínculos existentes. **Fonte: S1, 16/10/2026.**

### 5.2 Partes e cadastro

6. **[CONFIRMADO] Pessoas por contato.** Locação usa proprietário/locador, inquilino/locatário e fiador quando aplicável; venda usa vendedor/comprador. Não pedir nome completo livre redundante depois de selecionar o contato. **Fontes: S1, 10–11/10/2026.**
7. **[CONFIRMADO] Papéis incompatíveis.** A mesma pessoa não pode ser simultaneamente proprietário, inquilino ou fiador no contrato. A seleção deve impedir essas combinações. **Fonte: S1, 10/10/2026.**
8. **[CONFIRMADO] Cônjuge.** Ao marcar inclusão, puxar o vínculo existente; se faltar, permitir vincular rapidamente outro contato e aproveitar seus dados. Não oferecer pessoa já vinculada como cônjuge de outra. **Fonte: S1, 10/10/2026.**
9. **[CONFIRMADO] Completar contato.** Informação ausente do contato e preenchida no contrato deve voltar ao contato. A instrução é completar lacunas, não sobrescrever silenciosamente dado divergente já preenchido. **Fonte: S1, 10/10/2026.**
10. **[CONFIRMADO] Qualificação e concordância.** CPF deve ficar formatado, RG separado do órgão, e nacionalidade/estado civil/profissão devem ser aproveitados do contato. Ajustar locador/locadora e demais concordâncias, sem exigir órgão expedidor quando não há RG. **Fontes: S1, 09–11/10/2026; S2, 13/10/2026.**
11. **[CONFIRMADO] Diferenças entre documentos.** Na locação, retirar endereço de locador/locatário, mantendo o do fiador, e retirar telefone/e-mail do locador da qualificação. No ADM, endereço e telefone foram solicitados depois: não aplicar a retirada de um modelo aos demais. **Fontes: S2, 12–13/10/2026; S1, 19/10/2026.**
12. **[CONFIRMADO] Casal vendedor.** Não cadastrar os dois cônjuges como vendedores principais independentes para a mesma participação. O cônjuge acompanha a pessoa selecionada e compartilha sua participação, evitando duplicar nomes e percentuais. **Fonte: S1, 17/10/2026.**

### 5.3 Datas, dinheiro e condições

13. **[CONFIRMADO] Datas.** Usar datas brasileiras válidas, sem término anterior ao início; sugerir término um ano depois do início. “Hoje” preenche início mantendo essa sugestão, e assinatura usa por padrão a data do momento de criação do arquivo. **Fontes: S1, 10 e 16/10/2026.**
14. **[CONFIRMADO] [CONFLITO] Dia de pagamento.** A decisão posterior substituiu a data de vencimento da locação por dia de 1 a 31; na visualização, combinar dia com mês/ano atuais. A regra antiga de primeiro vencimento dentro do período ainda consta em `CONTRATOS.md`, seção de datas, e não expressa essa mudança. **Fontes: S1, 10, 16 e 17/10/2026.** **Alinhado em 02/11/2026:** o código já usa `dia_pagamento` (1 a 31) e o `CONTRATOS.md` foi corrigido.
15. **[CONFIRMADO] Valores e pagamento.** Aluguel e condomínio são dinheiro com formato brasileiro; formas de pagamento: dinheiro, Pix, cheque, boleto e transferência. Boleto tornou-se padrão, sem significar emissão ou liquidação automática pelo CRM. **Fontes: S1, 10 e 16/10/2026.**
16. **[CONFIRMADO] Inclusões.** Condomínio, água e gás têm controles próprios; se condomínio não incluso, permitir informar valor. No documento, citar inclusões marcadas, sem acrescentar “não incluso” para água/gás apenas porque não selecionados. **Fontes: S1, 10 e 17/10/2026.**
17. **[CONFIRMADO] Com administração.** Começa marcado na locação, em condições e assinaturas, gerando também ADM quando aplicável. Automatismo foi limitado expressamente à locação, inclusive externa. **Fontes: S1, 15–16/10/2026.**
18. **[CONFIRMADO] Valor negociado de administração.** Referência inicial de 10%, mas permitir alterar valor em reais sem alterar o percentual de referência. Atende casos em que o valor efetivamente cobrado fica abaixo do calculado pelo percentual. **Fonte: S1, 23/10/2026.**
19. **[CONFIRMADO] Configurações.** Índice, multas e outras condições padrão ficam em tela própria de contratos. IGP-M inicialmente padrão foi substituído por “Todos”, mantendo opção de índice específico e texto correspondente. **Fontes: S1, 10 e 17/10/2026.**
20. **[HIPÓTESE] Cálculo do reajuste.** “Todos” menciona alternativas no texto, mas não define escolher maior/menor/média nem efetuar reajuste automático. Não transformar seleção textual em algoritmo financeiro sem confirmação. **Fonte: S1, 17/10/2026, em conjunto com exclusões iniciais de 24/09.**

### 5.4 Validar, salvar e acompanhar arquivos

21. **[CONFIRMADO] Erros de preenchimento.** Destacar campo faltante/incorreto em vermelho com exclamação e mostrar mensagem vermelha no topo explicando ajustes necessários. Não apresentar falha em verde como sucesso. **Fontes: S1, 09–10/10/2026.**
22. **[CONFIRMADO] Externo também precisa de cadastro.** Exigir dados necessários à listagem/consulta, incluindo imóvel, partes, valores e datas pertinentes, mesmo quando o conteúdo é externo. Edição da locação externa deve acompanhar campos e interface da locação gerada. **Fontes: S1, 11 e 21/10/2026.**
23. **[CONFIRMADO] Retorno após salvar.** Voltar à lista da modalidade e abrir PDF em nova aba; salvar configuração também retorna aos contratos. Sair da edição por “Voltar aos contratos” preserva contrato selecionado. **Fontes: S1, 11 e 23/10/2026.**
24. **[CONFIRMADO] Histórico.** Ao inserir externo, manter a última versão gerada/editada pelo sistema; na substituição de contrato, ADM ou vistoria, novo arquivo vira atual e anterior permanece no histórico. Não apagar a trajetória ao substituir. **Fontes: S1, 11 e 21/10/2026, com confirmação expressa.**
25. **[CONFIRMADO] Anexação direta.** Selecionar categoria e clicar em “Adicionar documento”; escolher arquivo já deve anexá-lo. Não exigir outro botão de envio após escolha. **Fonte: S1, 23/10/2026.**
26. **[CONFIRMADO] Exclusão de anexo.** Só gerente/administrador, com confirmação. Não confundir excluir anexo com excluir contrato ou rescindir locação. **Fonte: S1, 23/10/2026.**
27. **[HIPÓTESE] Depois de excluir o atual.** `CONTRATOS.md` diz que reaparece o anterior da categoria; não foi localizada confirmação explícita desse efeito. Histórico na substituição não define sozinho todos os efeitos da exclusão. **Fonte: contexto de S1, 21 e 23/10/2026; documento citado.**
28. **[CONFIRMADO] Download restrito.** Corretor prepara/edita a base no escopo permitido, mas imprimir/baixar foi reservado à gestão. Consultar cadastro não equivale a poder obter seus documentos. **Fonte: S1, 24/09/2026, reiterada pelo agente em 09–10/10.**
29. **[CONFIRMADO] Erro não é documento.** Visualização abre PDF e download entrega formato solicitado, não mensagem de erro baixada como arquivo de contrato. A operação precisa ser ágil e funcionar quando o site estiver publicado. **Fonte: S1, 18/10/2026.**

## 6. Contratos — modelos e particularidades

- **[CONFIRMADO] Fidelidade.** Modelos enviados pelo escritório são a referência: preservar fontes, títulos, cláusulas e estilo de assinatura, alterando variáveis e correções expressamente solicitadas. Não reescrever livremente o texto jurídico nem usar contrato genérico no lugar. **Fontes: S1, 09–11/10/2026.**
- **[CONFIRMADO] Extenso.** Valores monetários têm número e extenso com destaques pedidos; duração é calculada entre datas, em número/extenso, e início/fim têm representação numérica e por extenso. Considerar centavos, singular/plural, grandes valores, anos bissextos e períodos incompletos, sem fixar exemplos. **Fontes: S2, 12–13/10/2026; S1, 14/10/2026.**
- **[CONFIRMADO] Assinaturas.** Quando a pessoa assina com cônjuge incluído, posicioná-los lado a lado; sem cônjuge, não deixar assinatura fictícia. Na locação foi posteriormente pedido retirar assinaturas dos locadores, exceção que não os elimina da qualificação nem vale automaticamente para ADM/venda. **Fontes: S1, 09/10/2026; S2, 13/10/2026.**
- **[CONFIRMADO] Legibilidade.** Linha de assinatura, nome e CPF ficam juntos na página; testemunhas seguem duas assinaturas lado a lado com título e espaço adequado. Logo não pode ser cortada, e data textual após as cláusulas fica à direita, substituindo pedido anterior de alinhamento à esquerda. **Fontes: S1, 17–19/10/2026.**
- **[CONFIRMADO] Espaçamento e redação.** Espaço antes da cláusula e, pelo pedido posterior, também entre título e texto abaixo. Aplicar correções de acento, crase, pontuação e concordância, inclusive locatário/locatária. **Fontes: S1, 17–19/10/2026.**
- **[CONFIRMADO] Base vazia.** Oferecer modelo Word editável da modalidade/garantia, sem dados reais; variáveis descritivas em MAIÚSCULAS e VERMELHO. Isso facilita terminar manualmente contratos fora do sistema. **Fontes: S2, 12/10/2026; S1, 14/10/2026.**
- **[CONFIRMADO] Local do modelo base.** Fica em Documentos, com select “Contrato base” sempre visível e botão “Download” ao lado, sem botão intermediário nem rótulo adicional “Word”. Substitui a localização anterior junto a Configuração padrão. **Fontes: S1, 14, 23 e 26/10/2026.**
- **[CONFIRMADO] Venda.** Usar vendedor/comprador, comissão, data de pagamento, fechamento e finalização do trâmite; não mostrar prazo restante, fiador, seguros, ADM ou vistoria. Podem aparecer documentos do imóvel, como inteiro teor e overlay. **Fonte: S1, 17/10/2026.**
- **[CONFIRMADO] Comissão de venda.** Referência de 5% com valor e percentual editáveis. Isso não entrega por si só o futuro rateio completo de comissão. **Fonte: S1, 17/10/2026.**
- **[CONFIRMADO] Formulário de venda.** Deve seguir padrão da locação, principalmente vendedores/compradores; a melhoria primeiro foi adiada e depois solicitada expressamente. **Fontes: S1, 17 e 23/10/2026.**

## 7. Administração e repasse

- **[CONFIRMADO] ADM distinto.** Formaliza administração pela Garcia e é gerado com a locação marcada “Com administração”. Não gerar automaticamente para venda/temporada sem modelo apropriado. **Fonte: S1, 15/10/2026.**
- **[CONFIRMADO] Qualificação.** Cada locador tem nome, nacionalidade, estado civil, profissão, endereço, telefone e documentos, em linhas conforme modelo e com separação entre pessoas. Apenas dados após os rótulos ficam em negrito, não os rótulos. **Fonte: S1, 19/10/2026.**
- **[CONFIRMADO] Percentual de repasse.** Vem da participação dos proprietários cadastrada no imóvel, com divisão igual inicial quando apropriado. Não criar rateio paralelo independente no ADM. **Fontes: S1, 29/09 e 19/10/2026.**
- **[CONFIRMADO] Método por contato.** Forma de recebimento pertence a cada proprietário/contato, não ao contrato inteiro. Substitui pedido anterior de escolher método na criação do contrato. **Fonte: S1, 19/10/2026.**
- **[CONFIRMADO] Apresentação do repasse.** Começar por nome completo e percentual, aproveitando CPF/CNPJ já identificado sem repetir titular. Se Pix, mostrar chave em vez de dados bancários desnecessários, separando os blocos das pessoas. **Fonte: S1, 19/10/2026.**
- **[CONFIRMADO] Minuta com dados faltantes.** Hermano escolheu baixar ADM com dados bancários incompletos destacados para preencher depois, em vez de bloquear por esse motivo. Isso não autoriza inventar conta/chave nem dispensar todo dado obrigatório. **Fonte: resposta expressa em S1, 18/10/2026.**
- **[CONFIRMADO] Padrão visual.** Assinaturas, testemunhas e data seguem o estilo da locação. Esse pedido visual não elimina automaticamente signatários específicos do ADM. **Fonte: S1, 19/10/2026.**
- **[CONFIRMADO] [CONFLITO] Taxa fixa no texto.** Hermano autorizou valor de administração negociado, mas a seção ADM de `CONTRATOS.md` ainda preserva cláusulas fixas de 10% e 50% de intermediação. É preciso decidir como refletir a negociação no documento para evitar divergência com a cobrança cadastrada. **Fonte: S1, 23/10/2026; comparação documental.** **Situação em 02/11/2026:** o valor negociado existe (`administracao_valor`) e o `CONTRATOS.md` registra que as cláusulas de 10% e 50% continuam fixas no documento; a decisão continua aberta (pergunta 13).

## 8. Resumo mensal e imóveis próprios

- **[CONFIRMADO] Ficha lateral.** Contratos têm uma coluna de cartões com foto, endereço, inquilino, aluguel, uso e tempo restante; seleção abre detalhes à direita. Valores, datas, partes, documentos, seguros, localização e histórico respeitam particularidades de cada modalidade. **Fontes: S1, 16–17/10/2026.**
- **[CONFIRMADO] Fim do contrato.** Ordenação inicial do mais próximo do fim ao mais distante, alterável pelo filtro; prazo restante passou de meses para dias. Sino aparece a 45 dias do fim. **Fontes: S1, 16–17/10/2026.**
- **[CONFIRMADO] Totais mensais.** Selecionar mês para previsão; próprios não entram em Aluguel de terceiros nem geram administração nesse resumo. Mostrar Aluguel, Administração, Próprio e **Total = Administração + Próprio**, conforme resposta explícita. **Fontes: S1, 16–17 e 23/10/2026.**
- **[HIPÓTESE] Previsão não é baixa.** As conversas definem expectativa mensal, não pagamento parcial, atraso ou conciliação. Não apresentar o total como recebido sem regra adicional. **Fonte: contexto de S1, 16 e 23/10/2026.**
- **[CONFIRMADO] Classificação próprio.** Por padrão abrange a imobiliária e um proprietário de referência indicado por Hermano, omitido nominalmente aqui, com seus imóveis selecionados. Gestão pode adicionar outros contatos e escolher imóveis individualmente ou todos. **Fontes: S1, 17 e 19/10/2026.**
- **[CONFIRMADO] Gestão por contato.** Só contatos adicionados à configuração devem aparecer nessa lista; seleção mostra imóveis com foto, endereço, inquilino e toggle individual/selecionar todos. Não listar automaticamente todo proprietário do CRM. **Fontes: S1, 19–20/10/2026.**
- **[CONFIRMADO] Remover da configuração.** Bloquear remoção do contato enquanto houver imóvel dele marcado próprio e orientar desmarcar antes. A ação retira da configuração, não exclui a pessoa do cadastro geral. **Fonte: S1, 20/10/2026; escopo também descrito em `imoveis-proprios.md`.**


## 9. Vistorias e inventário por ambiente

- **[CONFIRMADO] Ficha da visita.** Gerar Excel/PDF com Excelente/Bom/Ruim e observações em branco, usando modelos enviados de casa/apartamento mobiliado ou não. Hermano confirmou preenchimento durante a visita e quadradinhos vazios para marcação manual. **Fontes: S1, 19–20/10/2026.**
- **[CONFIRMADO] Tipos.** Abranger flat e kitnet, além de vistoria comercial para casa ou loja. Outros tipos podem ser avaliados depois, sem presumir modelo adequado. **Fontes: S1, 19 e 21/10/2026.**
- **[CONFIRMADO] Contagem.** Quartos incluem suítes, banheiros incluem os das suítes; banheiro da suíte fica junto do quarto correspondente. Exemplo genérico: três quartos, uma suíte e dois banheiros geram dois quartos comuns, uma suíte com banheiro e um banheiro social. **Fonte: confirmação em S1, 19/10/2026.**
- **[CONFIRMADO] Ambientes distintos.** Usar nome apropriado, como sala de TV, em vez de imprimir “Característica: ...” como item; numerar apenas se houver mais de um ambiente daquele tipo. Varanda e terraço são diferentes e podem coexistir. **Fonte: S1, 21/10/2026.**
- **[CONFIRMADO] Exclusões.** Infraestrutura e áreas comuns do edifício/condomínio não entram na vistoria da unidade; garagem/vagas também foram posteriormente excluídas do Excel. Isso limita o pedido inicial de reproduzir todas as características. **Fontes: S1, 19 e 22–23/10/2026.**
- **[CONFIRMADO] Não mobiliado.** Usar itens padrão por ambiente, sem distribuição de móveis inexistentes; quantidades vêm do imóvel. **Fonte: S1, 22/10/2026.**
- **[CONFIRMADO] Mobiliado.** “Adicionar características” deve permitir distribuir móveis por quarto, suíte, varanda, sala e cozinha. Havendo camas e vários quartos, não presumir em qual ficam: itens ambíguos aguardam escolha do usuário. **Fontes: S1, 22–23/10/2026.**
- **[CONFIRMADO] Cozinha.** Eletrodomésticos e itens típicos devem integrar a cozinha, que tem seção própria. Características preenchidas precisam aparecer na vistoria gerada, não só no cadastro. **Fontes: S1, 22–23/10/2026.**
- **[CONFIRMADO] Visual original.** Manter fontes, bordas, colunas, verde e organização dos arquivos enviados, alterando dados e quantidade de ambientes/itens. Identificação e logo ficam só na primeira página, numeração é contínua e ambientes não precisam começar em página nova. **Fonte: S1, 20/10/2026, incluindo confirmação.**
- **[CONFIRMADO] Continuação e linhas livres.** Ambiente pode continuar na página seguinte repetindo só cabeçalho da tabela; manter três linhas livres por ambiente. Retirar faixa vazia extra antes do próximo título, sem apagar essas linhas, e conter caixas dentro das linhas sem invadir o título verde. **Fontes: S1, 20–21/10/2026.**
- **[CONFIRMADO] Base versus realizada.** A mesma base serve para entrada/saída, com visualização PDF e downloads Excel/PDF; realizada exige documento anexado para cada ocasião. Visualizar entrada/saída deve abrir o anexo, nunca apresentar base como se a visita já estivesse documentada. **Fonte: S1, 22/10/2026.**
- **[CONFIRMADO] Navegação.** Base, entrada e saída ficam lado a lado; sem arquivo, mostrar “Anexe documento”. Editar características retorna ao contrato com o mesmo imóvel selecionado, não à listagem geral de imóveis. **Fontes: S1, 22–23/10/2026.**

## 10. Leads, funil, visitas e comunicação

- **[CONFIRMADO] Entradas.** Leads vêm de portais e cadastro manual, permanecem pendentes até contato e podem ter lembrete após intervalo a definir, sem prazo rígido de descarte. Distribuição inicial pela gestão é manual. **Fonte: S1, 24/09/2026.**
- **[CONFIRMADO] Funil inicial.** Operação em lista com marcar visita, visita reagendada, visita feita, vistoria feita e negócio fechado. Gestão movimenta e corretor é informado, sem assumir liberdade para mover todas as etapas. **Fonte: S1, 24/09/2026.**
- **[HIPÓTESE] Refinamento de etapas.** O agente sugeriu reagendamento como situação da agenda e etapa anterior à visita para chegada do lead. São propostas, não decisões confirmadas. **Fonte: resposta do agente em S1, 24/09/2026.**
- **[CONFIRMADO] Agendamento desejado.** Cliente poderá receber link sem login para escolher disponibilidade cruzada com agenda do corretor, reduzindo trocas para marcar horário. Notificações são internas e check-in/check-out não precisa de geolocalização. **Fonte: S1, 24/09/2026.**
- **[CONFIRMADO] Limites.** Não enviar confirmação automática de visita ao cliente nesta etapa nem oferecer remarcação/cancelamento autônomos. WhatsApp Business API, SMS e calendário dependem de custo/viabilidade, sem contratação automática autorizada. **Fonte: S1, 24/09/2026.**

## 11. Grupo OLX, publicação e vitrine

- **[CONFIRMADO] Operação e objetivo.** Imobzi encaminha anúncios ao Grupo OLX; o CRM deve centralizar publicação e consulta do que foi divulgado. Pedido de integração não comprova homologação da substituição. **Fontes: S1, 24/09 e 07/10/2026.**
- **[CONFIRMADO] Características e modalidades.** Mapear corretamente características selecionadas; quando o canal permitir venda/locação no mesmo anúncio, aproveitar, respeitando diferenças entre canais. Não prometer comportamento idêntico em todos. **Fonte: S1, 29/09/2026.**
- **[HIPÓTESE] Transição.** O agente propôs manter Imobzi até homologar substituição; `INTEGRACAO_GRUPO_OLX.md` diferencia preparação local de publicação real. Conferir cadastro ou gerar arquivo não prova aceitação do anúncio pelo portal. **Fonte: resposta em S1, 07/10/2026; documento citado.**
- **[CONFIRMADO] Site público.** Vitrine com imóveis, filtros, apresentação/história da empresa, privacidade e canais comerciais, mantendo identidade visual Garcia. Remover o link “Acesso da equipe” da área pública. **Fonte: S1, 07/10/2026.**
- **[CONFIRMADO] Localização aproximada.** Mapa público mostra região, não ponto/endereço exato, na lista e detalhe. Ficha interna permite copiar link público para enviar ao cliente. **Fontes: S1, 07–08/10/2026.**
- **[CONFIRMADO] [CONFLITO] Preço no site.** Hermano pediu remover “Exibir preço no site”, mas `ESCOPO.md` e trechos de `PENDENCIAS.md` mantêm opção individual de esconder preço. Retirada do controle é confirmada; esclarecer destino da política antes de pressupor continuidade dos textos antigos. **Fonte: S1, texto de 29/09/2026.** **Alinhado em 02/11/2026:** o controle único foi trocado por "Exibir preço de venda" e "Exibir preço de locação", que a vitrine respeita; o `ESCOPO.md` foi corrigido.
- **[HIPÓTESE] Conversa pública e lead.** `VITRINE_PUBLICA.md` descreve encaminhamento ao WhatsApp sem registro automático de lead; desejo geral de captação não define momento de criação, dados mínimos ou distribuição. É uma lacuna de definição, não automação já aprovada em detalhe. **Fontes: S1, 24/09 e 07/10/2026; comparação documental.**

## 12. Financeiro, decisões negativas e evolução

- **[CONFIRMADO] Referências de remuneração.** Planejamento inicial prevê locação administrada com 10% recorrente e 50% do primeiro pagamento por intermediação; sem administração, comissão equivalente a um aluguel. Venda tem referência negociável de aproximadamente 5%, reafirmada posteriormente. **Fontes: S1, 24/09 e 17/10/2026.**
- **[CONFIRMADO] Participação em comissão.** Regra inicial divide 50% para imobiliária e 50% para corretores internos; participação externa tem tratamento próprio, destinando 50% ao externo e subdividindo o restante. Gestor só recebe se participou do negócio; distribuição entre múltiplos envolvidos precisa de exemplos confirmados antes de automatizar. **Fonte: S1, 24/09/2026.**
- **[CONFIRMADO] Fase do comissionamento.** A decisão final inicial colocou regras completas e lançamento assistido na fase 3+, apesar de menções duplicadas na fase 2. Exibir comissão no contrato de venda não equivale a entregar esse módulo. **Fonte: S1, 24/09/2026; distinção reiterada pelo agente em 09/10.**
- **[CONFIRMADO] Rescisão planejada.** Escolher no encerramento se imóvel volta à disponibilidade, sai da administração ou fica só para venda. Efeitos financeiros/documentais de cada opção não foram completamente definidos. **Fonte: S1, 24/09/2026.**
- **[CONFIRMADO] Posteriores.** Migração do financeiro do Excel, nota fiscal municipal, relatórios, matching, calendários e comunicação foram discutidos para evolução. Custos/viabilidade condicionam integrações como Loft/CredPago, WhatsApp e SMS. **Fonte: S1, 24/09/2026.**
- **[CONFIRMADO] Não fazer nesta etapa.** Ficaram fora aplicativo do cliente, assinatura digital, renovação/reajuste automáticos, chat interno, roteirização, e-mail marketing, contraproposta formal complexa e integração ampla com ERP/gateway financeiro. Formas de pagamento no contrato não revogam essas exclusões. **Fonte: S1, 24/09/2026.**
- **[CONFIRMADO] Prévia ao vivo adiada.** Edição lado a lado com documento atualizado em tempo real é um plus, posterior ao funcionamento do fluxo principal. **Fonte: S1, 11/10/2026.**
- **[HIPÓTESE] Checklist documental.** O agente sugeriu separar checklist simples de regras configuráveis por inventário, falta de registro e custos documentais; fase e abrangência não ficaram confirmadas. Não transformar sugestão em compromisso fechado. **Fonte: respostas em S1, 24/09 e 09/10/2026.**
- **[HIPÓTESE] Estado de entrega.** `PENDENCIAS.md` contém blocos históricos e avisa que não representam todas as pendências atuais; mensagens “implementei” também não substituem validação funcional. Não reabrir automaticamente toda lista antiga nem considerar toda intenção entregue. **Fontes: respostas em S1, 28/09, 07 e 09/10/2026; comparação documental.**

## 13. Vocabulário do escritório

| Termo | Significado e fonte |
| --- | --- |
| Arquivo | **[CONFIRMADO]** Histórico de negociações e referência de mercado, não anexos genéricos. **S1, 24/09 e 02/10/2026.** |
| Fechamento | **[CONFIRMADO]** Negócio concluído, com valor efetivo distinto do anunciado. **S1, 24 e 29/09/2026.** |
| Contato | **[CONFIRMADO]** PF/PJ com vários papéis possíveis, não necessariamente usuário do CRM. **S1, 24 e 29/09/2026.** |
| Lead | **[CONFIRMADO]** Interessado recebido por canal ou cadastro manual, a encaminhar para atendimento. **S1, 24/09 e 09/10/2026.** |
| Locador / locatário | **[CONFIRMADO]** Papéis de proprietário e inquilino, com flexão conforme pessoa. **S1, 09–10/10/2026.** |
| Fiador / seguro-fiança / caução | **[CONFIRMADO]** Alternativas de garantia que mudam dados e cláusulas. **S1, 10–11/10/2026.** |
| Pagador | **[HIPÓTESE]** Papel referido na documentação; não foi localizada definição explícita de Hermano sobre diferença do inquilino e responsabilidades. **Contexto: S1, 24/09 e 10/10/2026; requer confirmação.** |
| Contrato base | **[CONFIRMADO]** Pode significar minuta preenchida ou modelo vazio; o download posterior “Contrato base” é o modelo com variáveis vermelhas. **S1, 10 e 14/10/2026.** |
| Contrato externo | **[CONFIRMADO]** Arquivo produzido/concluído fora, acompanhado de cadastro de gestão. **S1, 10–11/10/2026.** |
| ADM | **[CONFIRMADO]** Contrato de administração pela imobiliária, distinto do contrato com inquilino. **S1, 15/10/2026.** |
| Repasse | **[CONFIRMADO]** Destinação aos proprietários conforme participação e método de recebimento de cada contato. **S1, 19/10/2026.** |
| Próprio | **[CONFIRMADO]** Classificação de imóveis cuja receita se separa de aluguel de terceiros e administração. **S1, 17–23/10/2026.** |
| Vistoria base / realizada | **[CONFIRMADO]** Base é ficha a preencher; realizada é anexo da entrada/saída. **S1, 19 e 22/10/2026.** |
| Overlay / inteiro teor | **[CONFIRMADO]** Categorias documentais de imóvel que podem acompanhar venda; conteúdo e exigibilidade não foram suficientemente explicados nas conversas. **S1, 27/09 e 17/10/2026.** |

## 14. Perguntas em aberto

Cada pergunta abaixo é **[HIPÓTESE] / definição pendente**, não regra nova.

1. **Permissões:** o que Financeiro consulta/altera/baixa/exclui, e qual a diferença exata entre gerente e administrador? **Origem: S1, 24/09/2026; documentos de acesso.**
2. **Arquivo — acesso:** quem vê negócios alheios/externos, cadastra, corrige, exporta ou exclui eventos? **Origem: S1, 24/09 e 02/10; resposta de 28/09/2026.**
3. **Arquivo — campos:** além da localização mínima, quais dados são obrigatórios e como representar data/valor desconhecido ou informação de terceiro não comprovada? **Origem: S1, 24 e 27/09/2026.**
4. **Arquivo — m²:** qual área usar por tipo, como separar venda/aluguel e referências de inativos dos valores confirmados? **Origem: S1, 24 e 29/09/2026.**
5. **Arquivo — correção:** como corrigir erro, duplicidade ou fechamento cancelado sem apagar o histórico original? **Origem: S1, 02/10/2026.**
6. **Identidade:** telefone/e-mail familiar realmente bloqueia pessoas diferentes; como tratar RG sem UF/órgão e ausência de CPF? **Origem: S1, 02/10/2026.**
7. **Família:** união estável segue todas as regras de cônjuge/assinatura; como registrar separação sem alterar documentos passados? **Origem: S1, 09–10 e 15/10/2026.**
8. **Pagador:** pode diferir do inquilino, assina contrato, recebe boleto e precisa de contato próprio? **Origem: lacuna na definição de partes, S1, 10/10/2026.**
9. **Contrato ativo:** futuro bloqueia atual; venda e locação coexistem; como diferenciar encerramento, rescisão e exclusão sem perder histórico? **Origem: S2, 13/10; S1, 24/09/2026.**
10. **Datas:** dia 31 em mês menor vira último dia ou próximo mês; como tratar início em 29 de fevereiro e cobrança proporcional de períodos quebrados? **Origem: S1, 14 e 17/10/2026.** Resposta parcial do código: o dia 31 em mês menor vira o último dia do mês.
11. **Índice (respondido em 24/12/2026):** “Todos” permite qualquer índice ou o preço de mercado, como o proprietário acordar com o inquilino; “Sem reajuste” não existe. Falta saber se, com um índice só, a parte da livre negociação sai do texto. **Origem: S1, 17/10/2026; CONTRATOS.md.**
12. **Modelos:** qual texto de caução/locação comercial usar quando os enviados não cobrirem; quais vendas além do modelo fornecido serão geradas internamente? **Origem: S1, 09–11/10/2026.**
13. **Taxa/repasse:** como inserir valor negociado no ADM com cláusula de 10%; quando cobrar os 50% iniciais; qual base líquida/bruta e descontos do repasse? **Origem: S1, 24/09, 19 e 23/10/2026; conflito documental.**
14. **Próprio parcial:** quando só parte do imóvel pertence ao contato classificado, contar aluguel inteiro ou só fração? **Origem: S1, 17–23/10/2026.**
15. **Previsão mensal:** tratar proporcionalidade, primeiro mês, atraso, rescisão e pagamento parcial; será só previsão ou cobrança/baixa? **Origem: S1, 16 e 23/10/2026.**
16. **Arquivos externos:** precisam estar assinados ou podem ser minutas; ao excluir atual, revelar anterior ou deixar categoria vazia com histórico? **Origem: S1, 10–11, 21 e 23/10/2026; CONTRATOS.md.**
17. **Dados faltantes:** além da exceção bancária do ADM, o que bloqueia salvar, gerar e baixar e o que permite minuta sinalizada? **Origem: S1, 10 e 18/10/2026.**
18. **Versões:** mudanças em pessoa/imóvel afetam contrato salvo ou só nova versão; como resolver dado divergente já preenchido? **Origem: S1, 10–11/10/2026.**
19. **Guarda:** qual vínculo suspende os 45 dias, como tratar contrato encerrado, guarda jurídica e backups; quem valida a política LGPD? **Origem: S1, 09/10/2026.**
20. **Ambientes:** como distribuir itens quando há várias cozinhas, ambientes não previstos e alterações posteriores à vistoria realizada? **Origem: S1, 22–23/10/2026.**
21. **Publicação:** quem confirma anúncio publicado/retirado; quando WhatsApp público vira lead; qual política de preços após retirar o controle? **Origem: S1, 29/09 e 07/10/2026.**
22. **Rotina real:** quais passos ocorrem por WhatsApp, papel e Excel; quem confere documentação e libera assinatura/entrega de chaves? Não há relato suficiente para preencher essa sequência como fato. **Origem: lacuna entre S1, 24/09, 10 e 19/10/2026.**
23. **Prioridades:** quando entra checklist configurável e quais integrações pagas têm orçamento aprovado? **Origem: S1, 24/09; respostas de 09–10/10/2026.**
24. **Autenticação:** exclusão inicial de e-mail transacional admite exceção para recuperação de senha? A sugestão do agente não foi localizada como confirmação. **Origem: S1, 24/09/2026.**

