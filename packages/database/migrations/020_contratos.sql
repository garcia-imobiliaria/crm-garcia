-- Contratos de locação, venda e temporada: versões imutáveis, arquivos anexados e configuração.
CREATE TABLE contratos (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 criado_por UUID NOT NULL REFERENCES usuarios(id),
 imovel_id UUID NOT NULL REFERENCES imoveis(id),
 titulo TEXT NOT NULL,
 dados JSONB NOT NULL,
 versao INTEGER NOT NULL DEFAULT 1,
 criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
 atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
 -- A exclusão libera o imóvel sem destruir versões e anexos.
 excluido_em TIMESTAMPTZ,
 excluido_por UUID REFERENCES usuarios(id)
);
CREATE INDEX contratos_criador ON contratos(criado_por);
-- Um contrato ativo por imóvel, inclusive com gravações simultâneas.
CREATE UNIQUE INDEX contratos_imovel_ativo ON contratos(imovel_id) WHERE excluido_em IS NULL;

-- Cada gravação guarda a versão completa; documentos são gerados a partir dela.
CREATE TABLE contrato_versoes (
 contrato_id UUID NOT NULL REFERENCES contratos(id),
 versao INTEGER NOT NULL,
 dados JSONB NOT NULL,
 criado_por UUID NOT NULL REFERENCES usuarios(id),
 criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(contrato_id,versao)
);

-- Contratos externos e versões assinadas: PDF ou Word, até 10 MB, ligados à versão corrente.
CREATE TABLE contrato_arquivos (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 contrato_id UUID NOT NULL REFERENCES contratos(id),
 versao INTEGER NOT NULL,
 nome TEXT NOT NULL,
 mime TEXT NOT NULL CHECK(mime IN ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
 conteudo BYTEA NOT NULL CHECK(octet_length(conteudo) BETWEEN 1 AND 10485760),
 criado_por UUID NOT NULL REFERENCES usuarios(id),
 criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX contrato_arquivos_contrato ON contrato_arquivos(contrato_id);

-- Padrões dos novos contratos de locação; cada versão guarda uma cópia do que usou.
CREATE TABLE contrato_configuracao (
 id INTEGER PRIMARY KEY CHECK(id=1),
 dados JSONB NOT NULL,
 versao INTEGER NOT NULL DEFAULT 1,
 atualizado_por UUID REFERENCES usuarios(id),
 atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO contrato_configuracao(id,dados) VALUES(1,jsonb_build_object(
 'indice_reajuste','IGP-M','prazo_meses',12,'multa_atraso','','juros_mensal','','multa_rescisao','',
 'clausula_fiador',$modelo$Parágrafo Primeiro- Concordam com os termos fixados no presente contrato os Fiadores, já qualificados acima, e que se configuram também como principais pagadores, responsabilizando-se pelo fiel cumprimento do presente sem exceção de quaisquer cláusulas, mesmo que o presente contrato passe a vigorar por tempo indeterminado.

Parágrafo Segundo- Os fiadores renunciam expressamente os benefícios contidos nos artigos 827, 828, 829, 830, 831, 832, 833, 834, 835 e 836 do Código Civil Brasileiro.

Parágrafo Terceiro- Os fiadores não se eximirão de responsabilidade solidária, caso o contrato venha a ultrapassar seu prazo de vigência, tornando-se desta forma, contrato por prazo indeterminado persistindo a fiança até a efetiva devolução das chaves do imóvel, nos termos do Art. 39 da Lei 8.245/91.$modelo$,
 'clausula_seguro',$modelo$A LOCATÁRIA declara ter contratado a garantia locatícia denominada LOFT FIANÇA ALUGUEL, prestada pela LOFT SOLUÇÕES FINANCEIRAS S.A., pessoa jurídica de direito privado, inscrita no CNPJ nº 25.027.928/0001-90, doravante denominada simplesmente LOFT, comprometendo-se a cumprir integralmente os Termos e Condições Gerais da Fiança Aluguel (“T&C”), que passam a integrar o presente contrato como Anexo.

O LOCADOR declara estar ciente e concorda expressamente com as condições, limitações e regras aplicáveis à garantia prestada pela LOFT, especialmente quanto:

I – Ao valor máximo garantido pela fiança;

II – Às limitações da responsabilidade da LOFT;

III – ao prazo de vigência da garantia;

IV – Às condições para renovação da fiança;

V – À possibilidade de substituição da garantia por outra modalidade admitida pela LOFT, inclusive seguro garantia financeiro;

VI – Às hipóteses de encerramento da garantia;

VII – Á prevalência dos Termos e Condições Gerais da Fiança Aluguel sobre disposições contratuais incompatíveis;

VIII – Á rescisão imediata da garantia em caso de inadimplemento, pela LOCATÁRIA, da contraprestação devida à LOFT pela prestação da garantia (Taxa LOFT).

Parágrafo Primeiro. A LOFT poderá ser acionada pelo LOCADOR, por intermédio da IMOBILIÁRIA, para efetuar o pagamento dos débitos relativos aos aluguéis e encargos locatícios inadimplidos pela LOCATÁRIA, observados os limites e condições previstos nos Termos e Condições Gerais da Fiança Aluguel.

Parágrafo Segundo. A garantia será automaticamente encerrada na ocorrência do primeiro dos seguintes eventos:

a) entrega das chaves do imóvel ao LOCADOR;

b) expedição de certidão de despejo por Oficial de Justiça em ação de despejo;

c) desocupação e disponibilização do imóvel ao LOCADOR.

Ocorrendo qualquer das hipóteses acima, considerar-se-á rescindida a garantia prestada pela LOFT, ficando está desobrigada de qualquer pagamento ou indenização futura.

Parágrafo terceiro. Os pagamentos realizados pela LOFT serão efetuados à IMOBILIÁRIA, na qualidade de representante do LOCADOR, operando-se automaticamente a sub-rogação da LOFT nos direitos creditórios do LOCADOR em relação aos valores pagos, incluindo juros, multas moratórias, multas contratuais e demais encargos decorrentes da locação.

Parágrafo quarto. O LOCADOR reconhece e concorda que, uma vez efetuado o pagamento pela LOFT à IMOBILIÁRIA, ficará está integralmente exonerada de responsabilidade perante o LOCADOR, ainda que a IMOBILIÁRIA deixe de repassar os valores recebidos.

Parágrafo quinto. Na hipótese de exoneração, cancelamento ou encerramento da garantia por qualquer motivo previsto nos Termos e Condições Gerais da Fiança Aluguel, especialmente por inadimplemento da LOCATÁRIA perante a LOFT, este ficará obrigado a apresentar nova modalidade de garantia locatícia, aprovada expressamente pelo LOCADOR, no prazo máximo de 30 (trinta) dias, sob pena de infração contratual e adoção das medidas judiciais cabíveis, inclusive ação de despejo.

Parágrafo sexto. O endereço eletrônico (e-mail) informado pela LOCATÁRIA à LOFT será considerado válido para o recebimento de notificações, comunicações extrajudiciais e judiciais relacionadas ao presente contrato e aos Termos e Condições da Fiança Aluguel, independentemente de confirmação de recebimento, comprometendo-se a LOCATÁRIA a manter seus dados cadastrais permanentemente atualizados.

Parágrafo sétimo. Para fins de cumprimento das obrigações decorrentes deste contrato e dos Termos e Condições da Fiança Aluguel, o LOCADOR outorga à LOFT, de forma expressa, irrevogável e irretratável, poderes específicos para:

I – Atuar transitoriamente em substituição à IMOBILIÁRIA, exclusivamente em assuntos relacionados à Fiança Aluguel, nas hipóteses de rescisão motivada do contrato mantido entre a LOFT e a IMOBILIÁRIA;

II – Notificar a LOCATÁRIA para apresentação de nova garantia locatícia, nos termos do artigo 40, § 2º, da Lei nº 8.245/1991;

III – Contratar advogados e outorgar procurações para propositura, acompanhamento e condução de ações de despejo, cobrança, medidas cautelares, ações possessórias e demais procedimentos judiciais ou arbitrais relacionados à presente locação, quando houver adesão à solução de Gestão de Despejos disponibilizada pela LOFT;

IV – Conceder aos advogados contratados poderes especiais para transigir, desistir, firmar acordos, receber valores, dar quitação, renunciar direitos e praticar demais atos necessários à defesa dos interesses do LOCADOR, desde que relacionados à locação objeto deste contrato.

Parágrafo oitavo. Os poderes concedidos nesta cláusula permanecerão válidos durante toda a vigência deste contrato, salvo revogação expressa por escrito, sem prejuízo da validade dos atos anteriormente praticados.

Parágrafo nono. O exercício dos poderes previstos nos incisos III e IV do Parágrafo Sétimo fica condicionado à adesão do LOCADOR, por intermédio da IMOBILIÁRIA, ao serviço de Gestão de Despejos oferecido pela LOFT, observadas as regras previstas nos Termos e Condições da Fiança Aluguel.$modelo$,
 'clausula_caucao',$modelo$A garantia desta locação é a caução no valor de {garantia_valor}. Condições de constituição e restituição: {garantia_descricao}.$modelo$));
