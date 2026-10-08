# Grupo OLX — preparação local VRSync (29/09/2026)

Implementado: tela /integracoes/grupo-olx para administrador/gerente, conferência por anúncio, tabela de mapeamento de características e download autenticado do XML para revisão. Não há envio automático, URL pública de feed ou consulta real de desempenho nesta etapa local. Nenhum imóvel foi marcado para portal automaticamente (83 imóveis no acervo; zero selecionados na conferência inicial).

## Como preparar

1. Na ficha, marcar Publicar no Grupo OLX nos imóveis desejados. São elegíveis disponíveis e em negociação, ativos. Vendidos, alugados e inativos não entram.
2. Preencher no apps/api/.env OLX_CONTATO_NOME, OLX_CONTATO_EMAIL e opcional OLX_CONTATO_TELEFONE com o contato público da imobiliária; reiniciar a API. Não usar contato de proprietário. O .env.example documenta os campos.
3. Abrir Grupo OLX no menu e conferir novamente. Corrigir os impedimentos nos imóveis. A exportação é integral: um anúncio com erro bloqueia o arquivo inteiro; não é gerado feed vazio/parcial silenciosamente.
4. Baixar o XML para revisão. A conferência local não equivale à homologação/aceitação nos portais.

## Decisões de conversão

- Formato atual VRSync; o antigo formato ZAP está depreciado. Sale/Rent preserva venda e aluguel, com ListPrice e RentalPrice Monthly, em um anúncio. Não há conversão arbitrária para só uma modalidade. A exposição em cada canal depende do plano e do processamento do grupo.
- Aluguel mensal + temporada exige revisão: o portal permite somente um RentalPrice/período por anúncio. Temporada isolada usa Daily.
- Códigos internos e nomes em português são preservados. Um adaptador gera apenas os valores VRSync reconhecidos. Toda característica selecionada também compõe a descrição, separada por imóvel/condomínio/infraestrutura. Sem equivalente: somente descrição, com aviso e linha explícita na conferência; não vira filtro inventado. Ex.: sofá, vaga para carro elétrico (não significa carregador) e acesso sem escadas (não comprova acessibilidade integral).
- Alto padrão, permuta, orientação, construção e proximidades entram em texto público; esquina tem Feature equivalente. Mobiliado e permite animais também são preservados.
- Descrição final de 50–3000 caracteres, título de 10–100, sem truncamento. Valores e áreas inteiros conforme regra externa, com aviso quando descartadas casas decimais. IPTU anual, condomínio e área do tipo corretos.
- Terrenos/galpões/rurais usam LotArea; LivingArea adicional somente se cadastrado. A documentação conflita entre LotArea para esses tipos e LivingArea obrigatório: ausência de área útil gera aviso de homologação, sem inventar metragem.
- Fotos ordenadas com uma capa, no mínimo cinco, URLs públicas JPEG até 7 MB. Uploads locais protegidos e URLs PNG/WebP bloqueiam. Validação de URL é sintática: acessibilidade, MIME real e tamanho remoto precisam de verificação antes da ativação. Nenhuma foto é transformada, removida ou reenviada automaticamente. URLs sem extensão JPEG exigem revisão/conversão explícita.
- Um vídeo YouTube aceito; múltiplos vídeos ou URL incompatível bloqueiam. Tours têm aviso de não exportação.
- Endereço completo enviado com displayAddress Neighborhood. Não são exportados proprietários, documentos, chaves, notas internas, contatos privados ou histórico financeiro. ContactInfo é somente o contato público configurado.
- ListingID usa codigo_referencia (ou UUID quando ausente). Antes da ativação, conciliar com os IDs já usados no contrato para evitar duplicação. Não alterar códigos depois de iniciar sincronização.
- PublicationType STANDARD. Destaque pago e cotas não são inferidos.

## Ativação posterior

Disponibilizar feed e imagens por HTTPS público estável, com formato/tamanho verificados; definir e manter IDs; conciliar anúncios manuais e integrados com o atendimento do Grupo OLX, sem exclusão automática. Cadastrar URL no CanalPro, conferir plano/cotas, homologar XML e verificar relatório de processamento. O grupo consulta o feed aproximadamente a cada 12 horas; salvar preferência local não significa publicação confirmada. Não iniciar feed incompleto que possa retirar anúncios existentes.

O XSD indicado oficialmente não foi obtido: endpoint HTTP retornou 403 e HTTPS falhou na negociação TLS. Não foi desativada a verificação TLS. Portanto, falta validação pelo XSD/validador oficial e homologação com o grupo. Nenhum dado real foi enviado ao validador externo.

## Fontes oficiais consultadas

- https://developers.grupozap.com/feeds/integration.html
- https://developers.grupozap.com/feeds/xml-formats/
- https://developers.grupozap.com/feeds/connection_guideline.html
- https://developers.grupozap.com/feeds/integration_rules.html
- https://developers.grupozap.com/feeds/vrsync/elements/header.html
- https://developers.grupozap.com/feeds/vrsync/elements/listing.html
- https://developers.grupozap.com/feeds/vrsync/elements/details.html
- https://developers.grupozap.com/feeds/vrsync/examples.html
- https://developers.grupozap.com/feeds/xml_validator/

## Verificação

58 testes de API aprovados na rodada completa; sete testes específicos do adaptador aprovados após acrescentar atributos públicos. Lint e build Next aprovados. Teste web cobre rota autenticada, restrições de perfil, listagem de selecionados, botão de fotos e campo nativo escondido. Testes usam schema temporário, sem alterar o acervo.

Verificação final: smoke web aprovado e limpo; cenário HTTP positivo de download com venda/aluguel aprovado, além do bloqueio por pendências. XML sintético analisado com parser XML do .NET sem erro de sintaxe (não equivale a XSD). Navegador confirmou aparência do botão Adicionar fotos e abertura do seletor múltiplo. Características expandidas conferidas na nova tela. Graphify atualizado em modo somente código, sem IA (525 nós, 1199 relações).
