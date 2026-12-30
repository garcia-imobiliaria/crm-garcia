# Grupo OLX (ZAP, VivaReal e OLX)

O CRM monta um arquivo VRSync com os imóveis marcados, e o portal o lê sozinho cerca de duas vezes por dia. **O envio está desligado:** nada chega aos portais até existir `OLX_FEED_TOKEN` no servidor.

## No dia a dia

1. No cadastro do imóvel, ligar **Publicar no Grupo OLX**. Entram os ativos, disponíveis ou em negociação. Vendidos, alugados e inativos não entram.
2. No menu **Grupo OLX** (administrador e gerente), ver se o envio está ligado, quando o portal leu pela última vez, quais imóveis vão e quais ficam de fora, com o motivo.
3. Corrigir os que ficam de fora. O imóvel com erro não atrapalha os outros; dois com o mesmo código ficam os dois de fora.
4. **Baixar arquivo** serve para revisão. Não envia nada.

Sem nenhum anúncio pronto, ou sem o contato público, não há arquivo: uma lista vazia tiraria os anúncios do ar.

## Decisões de conversão

- Formato atual VRSync; o antigo formato ZAP está depreciado. Sale/Rent preserva venda e aluguel, com ListPrice e RentalPrice Monthly, em um anúncio. Não há conversão arbitrária para só uma modalidade. A exposição em cada canal depende do plano e do processamento do grupo.
- Aluguel mensal + temporada exige revisão: o portal permite somente um RentalPrice/período por anúncio. Temporada isolada usa Daily.
- Códigos internos e nomes em português são preservados. Um adaptador gera apenas os valores VRSync reconhecidos. Toda característica selecionada também compõe a descrição, separada por imóvel/condomínio/infraestrutura. Sem equivalente: somente descrição, com aviso e linha explícita na conferência; não vira filtro inventado. Ex.: sofá, vaga para carro elétrico (não significa carregador) e acesso sem escadas (não comprova acessibilidade integral).
- Alto padrão, permuta, orientação, construção e proximidades entram em texto público; esquina tem Feature equivalente. Mobiliado e permite animais também são preservados.
- Descrição final de 50–3000 caracteres, título de 10–100, sem truncamento. Valores e áreas inteiros conforme regra externa, com aviso quando descartadas casas decimais. IPTU anual, condomínio e área do tipo corretos.
- Terrenos/galpões/rurais usam LotArea; LivingArea adicional somente se cadastrado. A documentação conflita entre LotArea para esses tipos e LivingArea obrigatório: ausência de área útil gera aviso de homologação, sem inventar metragem.
- Fotos ordenadas com uma capa, no mínimo cinco. As guardadas no CRM saem em JPEG de até 7 MB, seja qual for o formato enviado. As de endereço externo precisam ser públicas e terminar em .jpg ou .jpeg; acesso, conteúdo e tamanho delas não são conferidos.
- Um vídeo YouTube aceito; múltiplos vídeos ou URL incompatível bloqueiam. Tours têm aviso de não exportação.
- Endereço completo enviado com displayAddress Neighborhood. Não são exportados proprietários, documentos, chaves, notas internas, contatos privados ou histórico financeiro. ContactInfo é somente o contato público configurado.
- ListingID usa codigo_referencia (ou UUID quando ausente). Antes da ativação, conciliar com os IDs já usados no contrato para evitar duplicação. Não alterar códigos depois de iniciar sincronização.
- PublicationType STANDARD. Destaque pago e cotas não são inferidos.

## Endereço do feed e das fotos

- Feed: `https://<site>/integracoes/grupo-olx.xml?token=SEGREDO`, no domínio do site, porque a API não tem endereço público. Responde 404 enquanto `OLX_FEED_TOKEN` não tiver pelo menos 32 caracteres ou quando o token não confere, e 503 quando não há arquivo a publicar.
- Fotos: `https://<site>/site/fotos/<id>.jpg`. Uma foto trocada ganha outro endereço, como o portal exige.
- A foto é pública enquanto o imóvel está no site **ou** marcado para o Grupo OLX, ativo, e disponível ou em negociação. Fora disso responde 404.
- `SITE_URL` diz à API o endereço do site; em produção o compose o preenche com `SITE_DOMINIO`.

## Como ligar

Muda os anúncios que estão no ar: combinar antes com a imobiliária.

1. **Plano e acesso.** Confirmar no Canal Pro se o contrato aceita integração por VRSync, quantos anúncios e destaques ele permite, e quem tem o acesso.
2. **Anúncios de hoje.** Levantar quais existem e de onde vieram (à mão ou de outro integrador). O portal recusa o anúncio do arquivo enquanto existir um feito à mão para o mesmo imóvel; esse precisa ser apagado no Canal Pro. Dois integradores não podem escrever no mesmo acervo.
3. **Perguntar ao suporte** (chamado.integracao@olxbr.com) o que a documentação não diz: o que acontece quando a leitura falha ou um anúncio sai da lista, se o endereço pode levar um token, como trocar de integrador, e se o CRM precisa de homologação.
4. **Contato público.** Em `/etc/crm-garcia/producao.env`, preencher `OLX_CONTATO_NOME`, `OLX_CONTATO_EMAIL` e, se houver, `OLX_CONTATO_TELEFONE`. Nunca o contato de um proprietário.
5. **Um ou dois imóveis.** Marcar só eles e corrigir o que a página apontar.
6. **Validador.** Baixar o arquivo e passá-lo no [validador oficial](https://developers.grupozap.com/feeds/xml_validator/) (até 30 MB). Isso envia os anúncios ao Grupo OLX.
7. **Token.** Gerar com `openssl rand -hex 32`, gravar em `OLX_FEED_TOKEN` e recriar a API com o compose. A página passa a mostrar **Envio ligado**.
8. **Conferir de fora** que o endereço abre com o token e responde 404 sem ele, e que uma foto abre.
9. **Cadastrar o endereço** `https://<site>/integracoes/grupo-olx.xml?token=SEGREDO` no Canal Pro ou com o atendimento. Ele é secreto: só o integrador o recebe.
10. **Depois da próxima leitura,** conferir a hora na página e, no relatório do portal, os aceitos e recusados, as fotos, o endereço e os valores. Só então o anúncio está publicado.
11. **Tirar um imóvel de propósito** e ver se o anúncio sai, antes de marcar os demais.

Não mudar o código de um imóvel depois de ligado: para o portal é outro anúncio.

**Para desligar,** apagar `OLX_FEED_TOKEN` e recriar a API. O endereço volta a responder 404. O que o portal faz com os anúncios já publicados é uma das perguntas do passo 3.

## Ainda não existe

- **Leads no CRM.** Chegam por e-mail, enviados pelo portal. Recebê-los direto exige um webhook e a homologação do Grupo OLX ([leads](https://developers.grupozap.com/webhooks/integration_leads.html), [segurança](https://developers.grupozap.com/webhooks/security.html)).
- **Relatório de importação no CRM** ([retorno](https://developers.grupozap.com/webhooks/integration_report_feeds_via_webhooks.html)), visitas pelos portais e compra de destaque.
- **Validação pelo XSD oficial:** o arquivo não pôde ser baixado (403 em HTTP, falha de TLS em HTTPS). O passo 6 a substitui.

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
