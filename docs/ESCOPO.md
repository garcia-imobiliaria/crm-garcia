# Escopo Geral — CRM Imobiliário

## Plataformas
- Site Público (clientes)
- Painel Interno Web + App Mobile (equipe) — nem tudo do painel aparece no site

### Separação dos produtos — requisitos confirmados em 24/09/2026
- **Sistema interno:** começa na web para a equipe. Regras de negócio, validação e permissões ficam no pacote de domínio (`packages/domain`), usado pelo painel e reutilizável por um aplicativo futuro (decisão D6 em `docs/plan/decisions/architecture.md`). Não implementar nem escolher a tecnologia do app agora.
- **Site público:** continua sendo um site responsivo para clientes, com busca e detalhes. Deve consultar endpoints próprios com campos explicitamente autorizados para publicação; nunca expor o objeto completo do cadastro interno, contatos de proprietários ou informações de auditoria.
- Mesma base de imóveis, produtos e contratos de acesso separados. Manter Next.js/React, Express e PostgreSQL enquanto atenderem ao projeto.

## Módulos

### 1. Autenticação e Perfis
- Login (usuário/senha)
- Perfis: Administrador, Corretor, Gerente, Financeiro (permissões diferentes)

### 2. Contatos e Leads
- Visão unificada: contatos manuais + leads de portais (Site, OLX, Viva Real...)
- Histórico de conversas/interações
- Integração WhatsApp (abrir conversa, puxar mensagens, registrar histórico)

### 3. Aluguéis e Financeiro
- Proprietário / Morador-Inquilino / Pagador claramente separados
- Taxa de administração por imóvel + soma consolidada da carteira
- (Quando chegarmos aqui: pedir mais ideias de funcionalidade)

### 4. Imóveis (núcleo do sistema)
- Padrão: mostrar só disponíveis; filtros rápidos p/ inativo/alugado/vendido
- Cálculo automático de valor por m² (imóvel, bairro, raio, cidade — venda e locação separados)
- Dupla finalidade (venda + locação no mesmo imóvel) → gera 2 posts/XMLs separados na OLX
- Evoluir a finalidade para combinações de venda, aluguel e temporada. Filtro com **Todos** por padrão, Venda, Aluguel e Temporada; preservar a dupla finalidade existente e a geração de anúncios por finalidade.
- Documentos anexos (tipos fixos: Overlay, Ficha Cadastral, Contrato...)
- Mapa + pontos de interesse próximos
- Orientação solar (seleção múltipla) + características dinâmicas por tipo de imóvel, respeitando padrão OLX
- Proprietário, captador, corretor responsável
- Toggles rápidos: Permite Placa / Já tem Placa / Exclusividade / Inativação rápida
- Seleção de portais de publicação
- Marca d'água automática ao fazer upload de foto
- Histórico de alterações + métricas de desempenho nos portais/site
- Banco de dados histórico (imóveis já vendidos/alugados, por nós ou terceiros) p/ inteligência de mercado

#### Características estruturadas e área comum
- Cadastrar/editar características separadamente da descrição, em catálogo extensível: **do imóvel**, **área comum** e **informações gerais**. Organizar ambientes, comodidades, estruturas, segurança e serviços dentro dessas categorias.
- Exemplos confirmados: cozinha, suíte master, churrasqueira, quadra de futebol, quadra poliesportiva, sauna e portaria 24 horas.
- Distinguir infraestrutura privativa da compartilhada, com códigos diferentes para churrasqueira, quadras, sauna etc. Uma casa pode ter quadra privativa sem pertencer a condomínio.
- As opções de área comum aparecem conforme tipo/uso do imóvel; o formulário não pergunta se o imóvel pertence a condomínio (decisão de Hermano, 29/09/2026). O campo `em_condominio` continua existindo para dados importados e para o filtro "Em condomínio"; o nome de edifício importado não confirma sozinho esse vínculo.
- Persistir características e recuperar seleções na edição; prepará-las para filtros e apresentação pública. Reutilizar atributos já estruturados, como mobiliado e aceita pet, sem criar cópias no catálogo.
- Mudança de tipo ou condomínio não pode apagar características silenciosamente: conservar a seleção, identificar incompatibilidades e exigir revisão explícita antes de salvar o novo contexto.

#### Busca, listagem interna e mapa
- Filtros principais visíveis, avançados inicialmente recolhidos, filtros ativos identificados, quantidade de resultados e ação clara de limpar.
- Lista e mapa compartilham critérios. Mover/aproximar o mapa aplica a área visível à listagem, respeitando filtros, e informa que existe um recorte geográfico.
- **Ver todos os resultados** restaura o enquadramento dos resultados dos filtros atuais. Não confundir com **Limpar filtros**.
- Desktop interno: dois imóveis lado a lado na área de resultados e mapa proporcionalmente menor que o da captura do Imobzi. Cartões concisos, com interação por mouse, teclado e toque.
- Hover/seleção de cartão destaca marcador; seleção de marcador identifica o cartão ou abre prévia.
- Contagens reais por bairro (com cidade/UF para distinguir homônimos) são diferentes dos agrupamentos de marcadores por proximidade. Mostrar rótulos e critérios de contagem distintos.
- Imóveis sem coordenadas permanecem encontráveis, com indicação e acesso explícito. Não posicionar imóveis por coordenadas inventadas ou centroides apresentados como endereço exato.

### 4.1. Site público — direção confirmada e decisões abertas
- Referência principal: https://vivaurban.z2app.com.br/empreendimentos. Identidade visual: https://www.garciaimoveis.com.br/. A captura anexada do Imobzi orienta a listagem interna, não a identidade de marca.
- Interfaces simples, pouca poluição, boa hierarquia e informações resumidas; detalhes completos na página do imóvel.
- Buscar três cartões por linha no desktop, preservando legibilidade e espaço para mapa; adaptar colunas para telas menores.
- Filtros expansíveis, avançados recolhidos inicialmente.
- **Confirmado pelo usuário:** preços aparecem nos cartões. O controle único "Exibir preço no site" foi retirado (Hermano, 29/09/2026); o cadastro tem "Exibir preço de venda" e "Exibir preço de locação", e a vitrine esconde o valor da finalidade desmarcada. O antigo `mostrar_valor_site` não aparece mais no formulário, mas a vitrine ainda o respeita quando está `false` (dados anteriores).
- **Confirmado pelo usuário:** preservar o tamanho útil do mapa e reduzir para duas colunas quando necessário.
- **Confirmado pelo usuário:** temporada usa valor de referência por diária, sem reservas ou calendário nesta etapa. Cadastro interno, edição, detalhe e filtro de temporada implementados; apresentação pública depende da etapa do site.
- Autorização de publicação deve combinar os campos existentes (`publicado_site`, `privado`, disponibilidade e exibição de preço por finalidade) conforme política definida antes de expor a API pública; definir também a precisão de endereço/coordenadas públicas.

### 5. Documentos e Contratos
- Gerador de contrato: usuário preenche campos, sistema gera Word + PDF (locação e venda de herdeiros; temporada e outros casos como contrato externo). Ver [CONTRATOS.md](CONTRATOS.md).

### 6. Avançado
- Funil de vendas (Kanban)
- Match automático imóvel × cliente
- Agendamento de visitas com calendário/lembretes

## Já construído até agora
- Banco de dados de imóveis + fotos + contatos/proprietários
- API REST (CRUD de imóveis)
- Importação real de dados do Imobzi (imóveis, fotos, proprietários)
- Painel web: listagem, detalhe, cadastro/edição de imóvel (base simples)
- Login integrado ao painel/API, permissões por perfil e cadastro de usuários pelo administrador
- Solicitação de exclusão pelo corretor, revisão pelo administrador/gerente e registro da decisão
- Busca/filtros/paginação, validações, migrações incrementais e testes automatizados
- Catálogo de 25 características (do imóvel, área comum e gerais), cadastro/edição/detalhe categorizados e validação de contexto sem perda silenciosa de seleções
- Finalidades combináveis (Venda, Aluguel e Temporada), diária de referência, validação de preços e filtro por finalidade incluindo combinações

## Pendências rastreadas separadamente
Ver `PENDENCIAS.md` e [plano de etapas e dependências](PLANO_EVOLUCAO.md). Os requisitos anteriores de upload/marca d'água, Google Maps, financeiro, documentos, leads e demais módulos permanecem válidos.

## Critérios de conclusão de uma funcionalidade
- Fluxo principal funciona de ponta a ponta com dados persistidos quando aplicável.
- Carregamento, ausência de resultados e erros tratados.
- Permissões verificadas na API e refletidas nas telas.
- Interface adequada aos tamanhos relevantes e acessível por teclado/toque.
- Fluxo validado e limitações explicitadas. Botão sem ação, mapa demonstrativo e dados fictícios não contam como entrega funcional.
- Registrar entrega, validações, pendências e próximo passo ao fechar cada etapa.
