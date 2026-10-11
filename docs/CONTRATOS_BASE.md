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
