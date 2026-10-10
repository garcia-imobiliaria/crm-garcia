# Contratos — modelos e regras de geração

Especificação de 09/10/2026 baseada nos três DOCX fornecidos pelo responsável. Esta análise define o comportamento do gerador; não representa um módulo já implementado nem revisão jurídica das cláusulas. Os documentos originais permanecem em Downloads e não foram incluídos no Git, pois ainda contêm dados pessoais.

## Modelos recebidos

- Compra e venda com herdeiros: múltiplos vendedores, compradores PF/PJ, espólio, descrição registral, sinal, saldo, distribuição por vendedor, contas de recebimento, corretagem, inventário e entrega da posse.
- Locação residencial com fiador: locadores, locatários, administradora, fiadores, imóvel, valores, encargos, datas, garantia e testemunhas.
- Arquivo denominado seguro-fiança: estrutura de locação e cláusulas específicas da Fiança Aluguel Loft. Confirmar a identificação do modelo e necessidade de outro modelo para seguro de seguradora. Não tratar essas duas garantias como equivalentes automaticamente.

## Participantes e cônjuges

Cada papel aceita uma lista de participantes, sem número fixo de vendedores. Cada participante tem sua própria qualificação e pode ter cônjuge vinculado. O cônjuge será incluído nos dados e terá sua assinatura ao lado da assinatura do participante correspondente. Sem cônjuge, omitir o bloco, o rótulo e a linha de assinatura, sem reservar um espaço vazio.

Repetir os blocos de qualificação e assinatura para todos os vendedores. Aplicar a mesma estrutura reutilizável aos locadores, locatários, compradores e fiadores. Duas testemunhas constituem registros separados, nunca cópias dos nomes dos contratantes.

Manter o casal junto na mesma página, com duas colunas de assinatura; permitir nomes longos e quebra de linha sem cortar a identificação. Não reaproveitar imagens de assinaturas de documentos anteriores. Cada nova geração contém campos para nova assinatura.

Não transformar automaticamente o cônjuge em coproprietário, vendedor, fiador ou beneficiário de pagamento: registrar seu papel no contrato. Se a mesma pessoa exercer dois papéis, identificar essa situação para evitar duplicações indevidas. Para PJ, qualificar a empresa e seus representantes e não inserir cônjuge do representante por inferência.

## Concordância

O formulário deve registrar o tratamento gramatical de cada pessoa; não inferir gênero pelo nome. Gerar locador/locadora, locatário/locatária, vendedor/vendedora, comprador/compradora e fiador/fiadora, além dos plurais correspondentes.

Concordar também artigos, contrações, pronomes, adjetivos e verbos: o/a, do/da, ao/à, ele/ela, inscrito/inscrita, obrigado/obrigada, representado/representada, promete/prometem, declara/declaram. Grupos exclusivamente femininos usam feminino plural; grupos masculinos ou mistos usam masculino plural. Tratamento ausente precisa ser resolvido no formulário antes da geração final.

Não fazer substituição global cega: identificar em cada trecho qual parte é o sujeito. Usar blocos parametrizados por papel para não alterar referências ao imóvel, à administradora, à seguradora ou a terceiros. Cônjuges apenas anuentes não alteram automaticamente a quantidade de vendedores usada na concordância coletiva.

## Campos e condições

- Dados pessoais: nome, nacionalidade, estado civil, profissão, CPF, RG e órgão expedidor, endereço, contatos e cônjuge quando houver.
- Dados empresariais: razão social, CNPJ, endereço e representantes.
- Imóvel: cadastro vinculado, endereço completo e descrição registral editável.
- Locação: aluguel, condomínio, inclusão de água/gás, encargos, vencimento, início, término, duração, índice previsto no contrato e garantia. Não pressupor condomínio incluso nem duração de 12 meses para todo negócio.
- Venda: preço, sinal, saldo, datas/condições de pagamento, divisão por vendedor e dados de recebimento. Validar totais e percentuais; armazenar dinheiro sem perda por ponto flutuante. Não aplicar uma divisão igual automaticamente.
- Datas, valores por extenso e identificação da administradora devem vir de dados estruturados. A data de assinatura não será herdada dos exemplos.
- Corretagem prevista no contrato pode ser informada manualmente; isso não antecipa o módulo de comissões da Etapa 3.

## Pontos encontrados nos documentos

1. O modelo de venda ainda contém nomes e documentos pessoais no encerramento, apesar de campos genéricos no início. Substituir integralmente pelos participantes do novo contrato.
2. Há alternância de singular/plural e de gênero ao longo das cláusulas. Corrigir por referência estruturada à parte, incluindo as assinaturas.
3. O modelo de garantia contém trechos repetidos sobre conservação e descumprimento de reparos, além de referência a fiadores. Revisar esses trechos na preparação do modelo sem retirar obrigações silenciosamente.
4. O modelo com fiador inclui entrega de tag, remanejamento de painel, reparo de rodapé e desconto no aluguel. São condições particulares; não devem se tornar padrão de todo imóvel. Preservar como referência para condições adicionais.
5. Nos modelos de locação, os espaços finais de testemunhas repetem identificações genéricas de inquilino/cônjuge. Gerar testemunhas a partir de sua lista específica.
6. Confirmar quais partes assinam diretamente e quais são representadas pela administradora em cada modelo. Não presumir que a assinatura da administradora substitui a de todas as partes.

## Fluxo previsto

Escolher imóvel e modelo → vincular participantes e cônjuges → preencher condições e garantia → conferir prévia com pendências → salvar versão → gerar documento conforme permissões.

Administrador e gerente podem baixar documentos. Corretor pode preparar o contrato conforme a matriz já definida. Preservar uma cópia dos dados de cada versão para que alterações posteriores no contato não modifiquem contratos anteriores.

## Validação antes da entrega do gerador

Cobrir vendedor único sem cônjuge; vendedora única; múltiplos vendedores com e sem cônjuge; grupo só de mulheres e grupo misto; comprador PJ; múltiplos fiadores; nomes longos; testemunhas independentes; assinatura do casal na mesma página; ausência de dados residuais dos exemplos. Conferir todas as páginas do Word/PDF renderizado, não apenas o texto extraído.
