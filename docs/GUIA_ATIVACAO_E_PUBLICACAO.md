# Roteiro de ativação — Garcia CRM

Atualizado em 02/10/2026. Planejamento: nenhuma contratação, alteração de DNS ou publicação foi feita.

## Por onde começar

1. Terminar e validar o sistema local.
2. Ativar/testar o Google Maps. É possível experimentar com a chave de demonstração do Google antes de contratar a configuração de produção.
3. Preparar a vitrine pública, hospedagem, armazenamento de fotos e cópia de segurança.
4. Publicar um ambiente de transição e testar com a equipe.
5. Homologar os anúncios do Grupo OLX, conciliando com os anúncios existentes.
6. Trocar o domínio principal somente depois da conferência final.

Você não precisa comprar outro domínio. Uma alternativa é manter o site atual no endereço principal e usar `novo.seudominio.com.br` para a nova vitrine e `crm.seudominio.com.br` para o painel. São exemplos: substitua pelo domínio que já possui. É preciso ter acesso ao gerenciamento do DNS, que pode estar em outra empresa, diferente de onde o domínio foi registrado. Também é possível testar no endereço temporário fornecido pela hospedagem. [Domínios e HTTPS no Render](https://render.com/docs/custom-domains).

## 1. Google Maps: passo a passo

### Teste local sem conta de faturamento

A documentação atual oferece **Maps Demo Key** para protótipos, com funcionalidades e cotas limitadas. Ela permite testar mapas, marcadores e eventos; não deve ser usada para operação de produção. [Guia oficial da chave de demonstração](https://developers.google.com/maps/documentation/javascript/demo-key).

1. Abra o guia acima e clique em **Get a Demo Key** usando a conta Google da imobiliária.
2. Leia e aceite os termos diretamente na sua conta. A chave é apresentada pelo Google.
3. No arquivo `apps/web/.env.local`, configure:

```dotenv
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=SUA_CHAVE
NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID=DEMO_MAP_ID
```

4. Reinicie o servidor do site. Se estiver usando a versão compilada, gere um novo build antes de iniciar.
5. Abra Imóveis e confira a visão da Paraíba. Abra um cadastro, marque o ponto no mapa e salve; depois volte à lista e teste zoom, deslocamento, filtro por região e Visão geral.
6. Confira também a troca entre mapa e satélite. O projeto usa Google Maps; não depende de instalar o Google Earth.

A chave de demonstração não foi solicitada por nós e o mapa não foi homologado com uma chave real nesta entrega. O `DEMO_MAP_ID` sozinho NÃO substitui a chave da API.

### Configuração para uso definitivo

1. Entre no Google Cloud com a conta da imobiliária e crie/selecione o projeto do CRM.
2. Vincule uma conta de faturamento quando decidir ativar a produção.
3. Em **APIs e serviços**, habilite **Maps JavaScript API**.
4. Crie uma chave de API. Aplique restrições de aplicação do tipo **Websites/HTTP referrers** e permita apenas os endereços usados. Exemplos: `http://localhost:3001/*`, `https://crm.seudominio.com.br/*` e o domínio da vitrine, se ela também usar mapas. Use preferencialmente chaves separadas para desenvolvimento e produção.
5. Em restrições de API, permita somente Maps JavaScript API para a chave atual. Novas APIs só devem ser habilitadas quando houver uma funcionalidade que realmente as use.
6. Crie um **Map ID para JavaScript**, necessário aos marcadores avançados, e configure a variável do Map ID. O catálogo e a ficha agora leem a mesma configuração.
7. Configure as duas variáveis na hospedagem ANTES do build. O prefixo NEXT_PUBLIC significa que a chave aparecerá no navegador; sua proteção é feita pelas restrições de domínio e API.
8. Ajuste cotas e alertas de orçamento. Alertas não são um limite rígido de gasto; dimensione as cotas para a operação.
9. Faça a conferência funcional novamente no domínio final.

Fontes: [Configuração da API](https://developers.google.com/maps/documentation/javascript/get-api-key), [proteção das chaves](https://developers.google.com/maps/api-security-best-practices), [marcadores avançados e Map ID](https://developers.google.com/maps/documentation/javascript/advanced-markers/start).

### O que pode impedir os imóveis de aparecerem

- Sem latitude/longitude salva, o mapa pode abrir normalmente e o imóvel continuar sem ponto. O cadastro permite apontar a localização ou informar coordenadas manualmente.
- CEP não determina o ponto exato de um imóvel; hoje a consulta de CEP preenche endereço, não geocodifica automaticamente.
- Erros de chave, API desabilitada, restrição de domínio incorreta ou faturamento aparecem na configuração do Google e no console do navegador. Conferir a porta local autorizada e gerar o build novamente após trocar variáveis públicas.
- Busca automática de endereço exige implementar geocodificação/Places e verificar as regras de uso e armazenamento de cada serviço antes de guardar seus resultados. Não está incluída apenas por habilitar Maps JavaScript API.
- Desenho do terreno continua para a fase posterior. A versão atual trabalha com pontos e filtros pelo enquadramento do mapa.

## 2. Grupo OLX: o que falta e como ativar

### O que já existe

No menu Grupo OLX, o CRM confere os imóveis selecionados, mostra problemas e o mapeamento das características e prepara XML VRSync. A exportação mantém venda e aluguel simultâneos. Baixar o arquivo não o envia ao grupo.

O formato exige título entre 10 e 100 caracteres; o formulário agora limita o campo a 100. [Campos dos anúncios](https://developers.grupozap.com/feeds/vrsync/elements/listing.html).

### Preparação da conta e do acervo

1. Confirmar com o atendimento/CanalPro que o contrato aceita integração própria via VRSync e quais canais, cotas e destaques estão habilitados.
2. Levantar os identificadores dos anúncios atuais e sua origem: cadastro manual ou outro integrador. O CRM deve manter IDs estáveis e conciliados; não ligar um feed novo por tentativa. Mudanças de ID podem criar duplicações ou descontinuar anúncios.
3. Definir o contato público da imobiliária. No servidor da API, configurar `OLX_CONTATO_NOME`, `OLX_CONTATO_EMAIL` e, opcionalmente, `OLX_CONTATO_TELEFONE`. Reiniciar a API após alterar.
4. Marcar Publicar no Grupo OLX somente nos imóveis que devem entrar. Abrir o menu Grupo OLX e corrigir as pendências. Não selecionar automaticamente todo o acervo.
5. Conferir o destino de cada característica. Campos equivalentes usam os valores oficiais; os demais seguem na descrição com identificação explícita, sem prometer que virarão um filtro do portal.
6. Revisar preços e modalidade. Venda/aluguel têm preços separados. Aluguel mensal e temporada no mesmo anúncio exigem escolher um período aceito pela integração; o sistema não escolhe escondido.

### Infraestrutura e código ainda necessários antes da ativação

7. Disponibilizar as fotos destinadas aos anúncios em URLs HTTPS estáveis, acessíveis sem login. Validar conteúdo JPEG, tamanho máximo de 7 MB e quantidade mínima indicada na conferência. Imagens internas protegidas, PNG/WebP ou links temporários precisam de tratamento. Esse adaptador de armazenamento ainda precisa ser implementado ao escolher a hospedagem.
8. Criar o endpoint de **feed publicado**, separado do download autenticado atual. Ele precisa servir XML ao robô externo e manter uma versão consistente/validada. Sua falha não deve produzir um feed vazio, retirando todo o estoque. Definir acesso conforme as regras do grupo sem expor API interna, contatos privados ou documentos.
9. Homologar um arquivo com o validador oficial e suporte. O XSD indicado na documentação falhou ao ser obtido na pesquisa anterior; a validação sintática local não substitui essa homologação.
10. Cadastrar a URL definitiva no CanalPro/atendimento e aguardar o ciclo de processamento. A consulta de feeds é periódica, aproximadamente a cada 12 horas, não uma publicação instantânea ao clicar no CRM. [Funcionamento dos feeds](https://developers.grupozap.com/feeds/integration.html).
11. Conferir o relatório: quantidade aceita/rejeitada, fotos, endereço, características, venda/aluguel e valores. Só então considerar o anúncio publicado. [Regras de integração](https://developers.grupozap.com/feeds/integration_rules.html).
12. Conciliar os anúncios antigos com o suporte. Nada deve ser excluído automaticamente nesta transição. Testar a retirada de um anúncio controlado antes de migrar a operação inteira.

### Recebimento de leads é outra parte da integração

Publicar XML não faz os leads entrarem automaticamente no CRM. Ainda precisamos implementar o webhook HTTPS de leads, a autenticação compatível com o grupo, deduplicação de eventos/contatos, registro da origem e vínculo com ListingID, distribuição manual e teste de entrega/repetição. O novo módulo Contatos já fornece a base de pessoas e o papel Lead, mas não representa um webhook conectado. Também falta receber relatórios de importação para atualizar o estado de publicação automaticamente. [Leads](https://developers.grupozap.com/webhooks/integration_leads.html), [segurança](https://developers.grupozap.com/webhooks/security.html), [retorno da importação](https://developers.grupozap.com/webhooks/integration_report_feeds_via_webhooks.html).

## 3. Hospedagem e transição do site

> **Decidido em 13/10/2026 (D1 em `docs/plan/README.md`):** o painel vai para um servidor próprio (VPS em São Paulo) com Docker Compose e Caddy, banco PostgreSQL e fotos em volumes do próprio servidor, em `crm.garciaimoveis.com.br`. O passo a passo está em [`deploy/RUNBOOK.md`](../deploy/RUNBOOK.md). A proposta com Render e R2 abaixo fica como referência para a vitrine pública e o armazenamento público de fotos (M3).

### Proposta inicial, ainda sem contratação

Para a equipe inicial, uma opção de operação simples é **Render para os serviços Node/Next e PostgreSQL gerenciado**, com **Cloudflare R2 para as fotos de divulgação**. É uma recomendação de arquitetura, não uma compra realizada. Antes de contratar, comparar o custo conjunto, região disponível/latência, capacidade de armazenamento e restauração.

| Componente | Onde fica hoje | Destino proposto |
|---|---|---|
| Painel CRM | Next.js no computador | Serviço web Next.js no Render |
| API | Node/Express no computador | Serviço Node no Render |
| Banco | PostgreSQL no computador | Render Postgres, na mesma região da API |
| Fotos novas | Pasta local da API | R2 para mídia, com separação entre conteúdo público e privado |
| Fotos importadas | Várias referências a URLs externas | Copiar acervo autorizado para armazenamento próprio antes de depender dele |
| Documentos | Banco local, protegidos por login | Banco protegido ou armazenamento privado, nunca o bucket público de anúncios |
| Vitrine pública | Ainda precisa ser concluída separadamente | Novo serviço/páginas públicas com apenas os dados permitidos |

Render suporta Next.js como servidor Node. O nosso painel tem sessão e rotas de servidor; não deve ser implantado como simples exportação estática. [Publicar Next.js](https://render.com/docs/deploy-nextjs-app).

### Passo a passo de publicação

1. Conferir acesso ao DNS do domínio existente e anotar os registros atuais. Identificar onde ficam site e e-mail atuais.
2. Fechar as pendências da vitrine pública. O projeto atual é principalmente o painel autenticado; apontar o domínio principal para ele não cria automaticamente o site de busca público.
3. Preparar um repositório privado contendo `web`, `api` e `sql`, com `.env`, uploads, dumps, credenciais e dados pessoais excluídos. Hoje o Git encontrado está dentro de `web`; incluir a API e migrações exige organizar esse repositório antes do deploy.
4. Criar o PostgreSQL gerenciado e os serviços da API e do Next na mesma região. Usar plano com funcionamento contínuo e backups adequados, a ser escolhido após conferir os valores atuais.
5. Configurar segredos na hospedagem conforme `apps/api/.env.example` e `apps/web/.env.example` (variáveis marcadas [produção]): na API, DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME ou DATABASE_URL, JWT_SECRET aleatório próprio, CORS_ORIGINS, TRUST_PROXY, SMTP e WEB_APP_URL; no Next, API_URL, APP_ORIGIN e as variáveis públicas do Maps (o cookie de sessão já é Secure em produção). Com configuração incompleta, API e painel recusam iniciar e listam o que falta. Manter credenciais de desenvolvimento separadas das de produção.
6. Ajustar a conexão do banco para TLS conforme o destino quando aplicável. O `pool.js` atual usa campos DB_* e ainda não configura TLS nem DATABASE_URL; não basta colar uma URL inteira no lugar de DB_HOST. Fazer esse ajuste e testar a conexão antes de migrar.
7. Para a API, manter a raiz do repositório, instalar com `bun install --frozen-lockfile` e iniciar com `bun run --filter @crm/api start`. Para o painel, raiz do repositório, `bun install --frozen-lockfile && bun run build` e comando de início `bun run --filter @crm/web start:production`, que usa a porta do ambiente. Definir a versão do Bun conforme `.bun-version`. As migrações devem estar disponíveis em `packages/database/migrations`, caminho lido por `apps/api/scripts/migrar.ts`.
8. Criar a configuração de armazenamento e migrar as fotos. A pasta comum de um serviço Render é efêmera; uploads não podem depender dela. Um disco persistente pode atender uma fase intermediária, mas é uma escolha diferente de R2 e exige backup e rota pública adequada para anúncios. [Discos persistentes](https://render.com/docs/disks).
9. Restaurar uma cópia do banco local no ambiente de teste e conferir cadastros, vínculos, documentos e fotos. Usar contas de teste e acesso restrito; não deixar essa cópia pública.
10. Configurar um subdomínio de transição e HTTPS na hospedagem, seguindo exatamente os registros DNS que ela fornecer. Não alterar registros de e-mail (MX/SPF/DKIM/DMARC) ao mudar apenas o site.
11. Testar com a equipe: login/recuperação, permissões, cadastro, edição, upload, filtros, contatos, Arquivo, Maps e integração de anúncios. Confirmar backup e fazer uma restauração de ensaio.
12. Na virada definitiva: combinar uma janela sem edição, fazer cópia final do banco/fotos, restaurar e conferir, então apontar o domínio principal para a vitrine nova. Manter o painel em seu subdomínio.
13. Preservar URLs antigas dos imóveis quando possível e preparar redirecionamentos para as URLs novas. Manter a estrutura anterior recuperável durante a conferência.
14. Se for preciso voltar, não basta reverter DNS depois que o novo sistema já recebeu alterações: é necessário reconciliar os dados novos antes de retomar o antigo.

**Quem faz o quê:** você escolhe a contratação, cria as contas da empresa, controla faturamento/contrato e aprova a virada. Nós preparamos código, variáveis, migração, testes e registros DNS necessários. Não é preciso contratar tudo para continuar desenvolvendo localmente.

## 4. Onde o banco e as fotos ficarão

**Hoje:** os dados permanecem no PostgreSQL do seu computador. As alterações desta entrega também foram aplicadas nesse banco, após backup. O banco não está no navegador nem no domínio.

**Na produção proposta:** os dados ficarão no PostgreSQL gerenciado do Render, na região escolhida. A API acessa esse banco pela conexão interna; o navegador fala com a aplicação. Restringir/desabilitar acesso externo do banco depois da migração, mantendo somente os acessos administrativos necessários. [Conexão e acesso ao Postgres](https://render.com/docs/postgresql-creating-connecting).

Planos pagos de Postgres oferecem recuperação conforme a janela do plano; manter também exportações periódicas protegidas fora do provedor e testar a restauração. Backup de banco não inclui automaticamente arquivos de fotos. [Backups do Render](https://render.com/docs/postgresql-backups).

**Fotos:** o banco guardará referência e metadados; os arquivos ficam no armazenamento de mídia. Em R2, usar domínio próprio para imagens de produção e liberar somente derivados/fotos aprovados para divulgação. Documentos e material privado permanecem em acesso autenticado. Não usar o endereço de desenvolvimento r2.dev como estratégia definitiva. [Publicação de mídia no R2](https://developers.cloudflare.com/r2/buckets/public-buckets/).

## Decisões ainda necessárias, sem impedir o trabalho local

- Qual é o domínio atual e quem administra seu DNS e sua hospedagem?
- Quem possui acesso à conta Google da empresa e ao CanalPro?
- Qual orçamento mensal deseja avaliar quando a fase local estiver pronta?
- Quais anúncios atuais vêm de outro integrador e quais foram inseridos manualmente?

Não coloque senhas, chaves privadas ou dados de cartão neste documento ou no repositório.


## Atualização de 05/10: endereço → coordenadas

Implementado no formulário: logradouro + cidade + UF acionam consulta após 1,2 segundo sem alterações. Número, bairro e CEP refinam a consulta. Apartamento, complemento e dados do proprietário não são enviados. O resultado específico preenche latitude/longitude e o mapa; grave com Salvar imóvel. Endereços ambíguos não recebem ponto automático. Resultados aproximados pedem conferência. Ajustes manuais e pontos existentes ao abrir a edição são preservados; mudar o endereço dispara nova consulta. Não é uma migração automática de todos os imóveis existentes.

Configuração necessária:
1. No Google Cloud, selecionar o mesmo projeto da chave usada no CRM.
2. Em APIs e serviços → Biblioteca, habilitar **Geocoding API**.
3. Em Credenciais → chave do CRM → restrições de API, permitir Maps JavaScript API e Geocoding API; manter as restrições de sites autorizados.
4. Verificar faturamento e cotas desse serviço. Não houve ativação ou contratação pelo assistente.
5. Reabrir o formulário, preencher um endereço e conferir o pino. Em caso de falha, usar Buscar ponto pelo endereço novamente ou ajustar manualmente.

Referência: https://developers.google.com/maps/documentation/javascript/geocoding

Validação local: lint, build e testes de endereço incompleto, resultado específico, ambiguidade, correspondência parcial e ponto aproximado aprovados. Consulta real com a chave do cliente ainda não verificada.


### Configuração efetiva: Geocoding v4 com chave Demo

A verificação autenticada no Console confirmou Geocoding API ativada no projeto Demo. A chave local existente respondeu HTTP 200 ao endpoint v4 em teste com endereço público do Google, sem ativação de plano, faturamento ou nova credencial.

O formulário agora chama POST /api/geocodificacao, protegido por sessão e perfis administrador/gerente/corretor. O servidor consulta Geocoding v4 com GOOGLE_GEOCODING_API_KEY em apps/api/.env (não versionar). Limite local: 20 consultas por minuto por usuário; timeout de 10 segundos. Resultados ambíguos ou genéricos não são gravados. As coordenadas só são persistidas ao salvar o imóvel.

Esta configuração substitui o serviço Geocoder JavaScript descrito anteriormente. Não é necessário ativar o teste com créditos para esta chave Demo. Após mudar a configuração, reinicie API e Web se estiverem rodando sem recarga automática.

Validação: consulta real via controller aprovada; teste de entradas, precisão, ambiguidade, falha externa e limite aprovado; lint e build aprovados. Nenhum cadastro real foi alterado durante a verificação.
> Atualização de 07/10/2026: consulte [Transição de publicação](TRANSICAO_PUBLICACAO.md) para o domínio confirmado, substituição do Imobzi e a preparação de feed/TLS implementada. As etapas abaixo que descrevem esses itens como ainda inexistentes foram superadas pela preparação local; a ativação externa continua pendente.
