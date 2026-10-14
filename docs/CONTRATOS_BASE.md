# Contratos base de locação

Atualização de 10/10/2026. Menu Contratos → Novo contrato / Configuração padrão.

## Cadastro e contatos
A garantia é o primeiro campo: Fiador, Seguro-fiança ou Caução. Ela determina a cláusula e a exibição dos fiadores ou do valor da caução. Nacionalidade, estado civil e profissão também ficam no cadastro do contato. Ao salvar o contrato, somente dados vazios no contato são completados; valores existentes são preservados. O contrato mantém sua própria versão dos dados.

Ao incluir cônjuge, o vínculo existente é consultado e seus dados são preenchidos. Sem vínculo, pode-se escolher um contato disponível. O salvamento grava o vínculo recíproco. Uma restrição no banco impede dois cônjuges por pessoa, inclusive com acessos simultâneos. Remover a inclusão no contrato não desfaz o vínculo pessoal; isso é feito na ficha do contato. Pessoas sem acesso não são expostas. Participantes não podem repetir entre os papéis ou como cônjuge.

Datas usam DD/MM/AAAA. O término sugerido é início + 12 meses, com ajuste de anos bissextos; a configuração pode alterar o prazo padrão. O término deve ser posterior ao início e o primeiro vencimento deve estar dentro do período. Assinatura vem com a data atual de São Paulo. Valores usam reais; água, gás e condomínio têm opções de inclusão. Quando o condomínio não está incluso, informe seu valor, inclusive zero se não houver. Pagamento: dinheiro, Pix, cheque, boleto ou transferência.

O formulário sinaliza campos inválidos em vermelho e mostra resumo no topo. O cadastro pela API ainda permite rascunhos incompletos; a geração exige os dados essenciais. Nenhum fechamento é lançado automaticamente.

## Configuração padrão e versões
Administrador/Gerente definem índice (IGP-M inicial), prazo, multa por atraso, juros, multa rescisória e textos das três garantias. Multas e juros começam vazios. Marcadores disponíveis nas cláusulas: {garantia_valor}, {garantia_descricao} e {fiadores}. Contratos salvos mantêm o snapshot usado; alterar padrões não reescreve documentos antigos. Alterações concorrentes são recusadas por versão.

## Documentos e acesso
Word e PDF são gerados a partir da versão salva. Cônjuges assinam lado a lado. Pode anexar PDF/DOCX externo de até 10 MB, vinte arquivos por contrato, armazenados no banco local e vinculados à versão. Arquivos anexados não são incorporados ao texto. DOCX passa por inspeção estrutural e bloqueio de macros/objetos incorporados.

Administrador/Gerente podem baixar. Corretor prepara seus contratos com revalidação de acesso aos imóveis e contatos. Marketing/Financeiro não acessam. Migrações 018 e 019 aplicadas localmente; a 019 verifica conflitos de cônjuges antes de ativar a restrição.

## Limites e validação
A minuta contém qualificação, imóvel, prazo, valores, encargos, cláusula de garantia configurável, condições adicionais e assinaturas. Não importa automaticamente todas as cláusulas dos modelos antigos. Compra e venda/herdeiros não faz parte desta tela.

47 testes de integração e 27 unitários aprovados, além de build, lint, sintaxe e smoke Next/Express com downloads e upload de documentos. A versão inicial do PDF foi renderizada e conferida. Word validado estruturalmente; conferência visual em Word/LibreOffice segue pendente por ausência do renderizador local.

## Modelos enviados — revisão 1
Novos salvamentos usam modelo_original=1: as 19 cláusulas dos modelos Fiador e Seguro Fiança (cláusula LOFT autorizada pelo usuário). Dados pessoais, endereço, datas, valores e condições são substituídos. Word/PDF são gerados com nova diagramação; não são cópias visuais exatas do original. Revisões antigas permanecem inalteradas. Para atualizar uma minuta antiga, abra e salve novamente.
O arquivo de herdeiros está extraído para futuro formulário de compra e venda, ainda não disponível na tela de locação. Caução usa a base de locação e sua cláusula configurada.
RG e órgão expedidor separados e opcionais; CPF mascarado; nome obtido do contato. Listagem com abrir, Word e PDF; salvar retorna à listagem. Migração 020 aplicada sem modificar percentuais existentes.

## Modalidades e formatação original — 11/10/2026
Menu Contratos com acesso a Venda, Locação e Temporada e expansão lateral. Listas por modalidade incluem participantes, valores, datas, consulta, edição, downloads e histórico. Temporada usa somente contratos externos, por decisão do usuário. Venda usa o modelo específico de herdeiros (campos de espólio, sinal, saldo, comissão, contas, rateios e posse); outros casos podem ser anexados como externos.
Metadados da listagem são obrigatórios para anexos. O arquivo atual é o último anexado à versão corrente; em cadastros externos, editar metadados mantém o arquivo anterior até novo envio. Nenhum snapshot do sistema é apagado ao anexar. O histórico mostra a última versão do sistema e o último anexo, ou duas versões do sistema sem anexos. Word fica indisponível quando o único arquivo atual recebido é PDF.
Salvar abre a página PDF em nova aba (sujeito à permissão de pop-ups do navegador), retornando a origem à modalidade correspondente. A prévia ao vivo não foi implementada conforme prioridade pedida.
Novas versões modelo_original=2 preenchem os DOCX originais em api/src/modelos/docx, mantendo estilos, cabeçalho, rodapé, títulos e o modelo das assinaturas. Casais ficam lado a lado, e os blocos repetem para participantes adicionais. O texto das versões modelo_original=1 e das minutas anteriores continua com seus geradores antigos. Para adotar o modelo fiel em um cadastro antigo, salve nova versão.
A conversão fiel de PDF é local pelo Microsoft Word instalado, com macros e atualização de links desativadas. Requer Windows + Word para este mecanismo; preparar LibreOffice/serviço equivalente antes de implantar em hospedagem Linux. Temporários são removidos; fila serial evita conversões simultâneas e o cache em memória limita-se a vinte resultados. Não há envio dos documentos a terceiros.

Validação final em 12/10/2026: 33 testes unitários, 48 de integração, build e lint aprovados. Smoke Next/Express aprovado, incluindo consulta por modalidade, visualização, histórico e conversão de Word anexado para PDF pelo proxy autenticado. PDFs dos três modelos conferidos visualmente; teste adicional com cônjuge e múltiplos proprietários confirmou assinaturas lado a lado e sem ultrapassar margens. Réguas do modelo foram limitadas às células, preservando cor e espessura. A primeira conversão local leva cerca de um minuto neste computador; a página aguarda e reutiliza conversões em cache.

## Valores por extenso e download do modelo — 14/10/2026
Os valores monetários gerados usam centavos inteiros, sem arredondamento em ponto flutuante. Aluguel, condomínio, caução, preço de venda, sinal, saldo e comissões incluem número e extenso. Na venda, valores identificados com R$ nos rateios também recebem extenso quando ainda não o possuem. CPF, contas e percentuais não são tratados como dinheiro.
O prazo de locação é calculado em meses completos de calendário mais os dias restantes; o aniversário é ajustado ao último dia do mês quando necessário (31/01 a 28/02 = um mês; 29/02/2024 a 01/03/2025 = doze meses e um dia). Início, término e assinatura exibem data numérica e extenso. Valores, datas e durações calculados mantêm negrito no Word/PDF.
Administrador/Gerente encontram Download contrato base ao lado de Configuração padrão. Modelos: Fiador, Seguro-fiança/LOFT, Caução e Venda/Herdeiros. Temporada continua somente com arquivos externos. Os modelos usam campos descritivos em maiúsculas e vermelho, incluindo campos opcionais e assinaturas. O download não consulta contatos, imóveis ou configurações do banco; mantém a identificação fixa da Garcia e da LOFT quando aplicável. Metadados de autoria herdados dos originais são removidos.
Validação: testes de centavos, singular/plural, milhares/milhões/bilhões, datas inválidas, anos bissextos e meses incompletos; permissão e conteúdo do download; fluxo autenticado pelo proxy Next/Express; verificação de negrito/cor em OOXML e conferência dos documentos renderizados pelo Word local. Não foi necessário migrar nem alterar dados cadastrais.
