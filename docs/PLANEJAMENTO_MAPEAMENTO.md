# Planejamento — Arquivo, Mapeamento e Imóveis

## Atualização de interface — 04/11/2026

- O mapa inicia em satélite. A barra interna contém mapa/satélite, régua, pin, edição do polígono, Street view e, por último, Mostrar Arquivo. Tela cheia permanece separada no canto superior direito.
- A seleção inclui áreas e pins, com o ponto central da imobiliária primeiro. Um pin novo é posicionado antes de receber nome; pins existentes oferecem renomear e excluir, respeitando criador/administrador e confirmação de exclusão.
- A ficha abaixo do mapa é informativa, com cards de valores/medidas, descrição, responsáveis, imóveis vinculados e histórico. Sua edição abre uma página própria com cards e barra de salvar, como no cadastro de imóveis.
- Os seletores de imóveis e de pessoas com acesso adicionam cartões removíveis. Administradores e criador continuam obrigatórios. Proprietários vêm dos imóveis vinculados.
- Retirada a opção de imagens históricas; não existe seleção de data de imagem nesta entrega.
- O usuário adiou a ativação do faturamento do Google. Por isso `NEXT_PUBLIC_STREET_VIEW_ENABLED` fica falso por padrão: o controle de arraste pode ser testado, mas não consulta panoramas nem reserva eventos enquanto estiver desativado. A ativação futura exige configurar o Google Cloud e recompilar o painel; as cotas existentes continuam aplicáveis.

Registro das instruções de Hermano em 31/10/2026. Documento de intenção, não descrição de funcionalidade entregue. Ainda será complementado pelo usuário.

## Limite desta etapa

Somente registrar e discutir ideias. Não codar, criar branch ou fazer commit agora. O nome solicitado para a futura branch é `Mapeamento`; sua criação fica adiada diante da instrução explícita de não criar branch nesta etapa.

## Arquivo — confirmado

- Mostrar imóveis em geral como histórico e também mapeamentos de terrenos/casas. Ambos aparecem por padrão.
- Havendo vários registros históricos do mesmo lugar, mostrar o mais recente na visualização principal, preservando acesso aos anteriores ao clicar.
- Detalhe simples com área, valor, comprador, vendedor e demais dados pertinentes. A estrutura exata deverá ser discutida com Hermano, tomando contatos, imóveis e contratos como referência.
- Esta solicitação amplia o conceito anterior do Arquivo. Ainda esclarecer se “imóveis em geral” inclui disponíveis/em negociação ou apenas registros históricos; não presumir revogação de todas as regras anteriores.

## Mapeamento — confirmado

- Nova tela para mapeamentos de áreas e casas, inicialmente.
- Toggle para incluir ou ocultar registros do Arquivo. Ainda confirmar estado inicial e significado preciso da combinação, mantendo possibilidade de ver apenas mapeamentos.
- Google Earth é referência de experiência, não uma escolha técnica já aprovada: mapa normal e satélite, sem visão 3D.
- Desenhar contornos e dimensionar áreas, com experiência semelhante à régua e controle de opacidade/preenchimento.
- Perguntar quais funcionalidades do Google Earth Hermano deseja trazer antes de definir a ferramenta.
- Importar e exportar KML para intercâmbio com Google Earth.
- Existência prévia de imóvel não deve impedir importação/criação de mapeamento. Disponibilizar vínculo fácil com imóvel pela tela Mapeamento.
- Controle “mostrar para todos” desativado por padrão. Apenas criador e administrador podem editar; não estender automaticamente essa permissão ao gerente.
- Preferência por criar/editar áreas no CRM; se inviável, trabalhar por importação/exportação via Google Earth, preservando dados, vínculos e cadastros anteriores, acrescentando os novos.
- Criar/editar mapeamentos exclusivamente na tela Mapeamento; em Imóveis, somente visualizar.
- Viabilidade e baixo custo financeiro são condições da escolha. Pesquisa documental e avaliação de custos serão realizadas em conjunto em etapa posterior, sem promessa de custo ou compatibilidade nesta anotação.

## Imóveis — confirmado

- Imóveis continuam como pins; mapeamentos aparecem como áreas demarcadas.
- Se pin e área estiverem no mesmo local, mostrar ambos.
- Abrir descrição ao clicar no pin ou na área. Confirmar conteúdo quando a área não tem imóvel vinculado ou tem vários.
- Remover controle de locomoção do mapa no canto inferior direito, indicado na imagem enviada. Não confundir com zoom, seleção de camada ou tela cheia.
- Toggle para mostrar/ocultar mapeamentos; estado inicial ainda não definido.
- A abertura por clique revisa a preferência anterior de informações ao passar o mouse; confirmar se prévias ao passar o mouse também devem desaparecer.

## Decisões complementares de 31/10/2026

- Uma área pode reunir várias casas contíguas. Cada casa conserva cadastro e vínculos próprios e pode ser vendida individualmente. O conjunto também pode ser vendido. Um imóvel ligado a várias áreas é situação rara, sem proibição definida.
- Compartilhar significa liberar para a equipe interna da imobiliária. A área privada é visível somente para criador e administrador. A mesma regra vale no Arquivo. Quem tem permissão para editar pode alterar a visibilidade. Clientes jamais recebem acesso.
- O conjunto inicial de ferramentas inclui desenho, área em m², distância, perímetro, edição dos pontos do contorno, desfazer/refazer, nomes, cores, opacidade e organização por pastas ou camadas. Outros recursos poderão ser discutidos.
- Reimportação idêntica conserva o registro existente. Alteração identificada atualiza a área com histórico e preserva os vínculos. Em KML parcialmente válido, o usuário revisa cada terreno afetado, compara os dados existentes e recebidos e escolhe qual versão manter.
- Prioridade financeira de custo adicional zero. Se houver cobrança prevista, apresentar os valores para análise. Edição no CRM e intercâmbio por KML continuam alternativas para decisão de Hermano após a pesquisa.

## Pesquisa inicial e proposta para avaliação

- Para sugerir imóveis de uma área, verificar se o pin cai dentro ou na borda do contorno. Conferir endereço, número e unidade quando disponíveis e oferecer seleção manual. Casas vizinhas podem compartilhar uma área comercial sem representar o mesmo imóvel. [Teste espacial de cobertura](https://postgis.net/docs/ST_Covers.html)
- Para reconhecer a mesma área numa reimportação, propor um identificador persistente exportado no KML. Sem identificador reconhecido, comparar contornos e usar endereço como apoio à revisão. Ainda falta verificar com um arquivo de exemplo se o identificador sobrevive à edição e reexportação no Earth. [Referência KML](https://developers.google.com/kml/documentation/kmlreference)
- A leitura e gravação local de KML pode dispensar chamadas pagas de mapas. O custo de exibir mapa e satélite no CRM depende do provedor e do uso total. Na tabela global de Dynamic Maps do Google, os primeiros 10 mil carregamentos mensais estão na franquia gratuita e os próximos custam US$ 7 por mil na primeira faixa paga. Verificar consumo já existente na conta antes de estimar o custo adicional. [Preços do Google Maps](https://developers.google.com/maps/billing-and-pricing/pricing)

## Consulta do histórico no Arquivo — confirmado em 31/10/2026

- Ao clicar em um lugar no mapa, mostrar um resumo do local com o negócio mais recente por padrão.
- A ficha lateral segue o padrão de Contratos. Ela permite consultar o histórico do local e expandir os negócios anteriores para ver data, área, valor, comprador e vendedor.
- O destaque segue a data do negócio. Se uma venda de 2021 for cadastrada depois de uma venda de 2025, a venda de 2025 continua no resumo do mapa.

## Pontos para a próxima conversa

1. Permanecem em aberto a janela padrão de cinco anos, os estados iniciais dos toggles nas telas Mapeamento e Imóveis e o conteúdo da ficha ao clicar numa área sem imóvel vinculado.

## Implementação e decisões posteriores

A implementação está na branch Mapeamento. O uso de Google Maps sob demanda e a manutenção do intercâmbio por KML foram aprovados. A tela Mapeamento permite edição pelo criador e administrador. O compartilhamento permite consulta por corretores e gerentes. Marketing, Financeiro e clientes ficam fora desse módulo.

### Fluxo do escritório

1. Em Mapeamento, abrir o mapa para desenhar ou selecionar um KML para conferir seus terrenos individualmente.
2. Conferir a área, dar um nome e ajustar pasta, cor e opacidade. A área começa privada. Salvar cria o registro no CRM.
3. Na ficha da área, revisar os imóveis sugeridos pelo pin ou buscar um imóvel pelo nome/endereço. A seleção explícita confirma o vínculo.
4. Na reimportação, comparar a proposta com o cadastro e escolher a versão. A exportação de áreas cadastradas inclui um identificador estável. Alterações criam revisões e preservam os vínculos.
5. Consultar os contornos em Imóveis e Arquivo pelo controle de exibição. No Arquivo, os eventos ligados ao mesmo imóvel são apresentados pelo negócio mais recente, com acesso ao histórico anterior.

### Validação em 03/11/2026

O KML fornecido foi aberto no Chrome em um banco descartável. Foram identificadas quatro áreas e um ponto. Uma área foi cadastrada, exportada e reimportada mantendo um cadastro e uma versão. Dois cenários automatizados no Chrome passaram, incluindo um arquivo sintético com pasta, cor e opacidade. A interação de desenho sobre imagens reais de satélite ainda requer conferência com a chave e a conta de mapas da imobiliária.

### Revisão da tela
O mapa abre automaticamente. Desenhar nova área inicia a marcação dos vértices no mapa. Importar KML mostra os contornos e os pontos de referência antes da gravação. Uma área privada é visível para criador, administrador e gerente, com edição pelo criador ou administrador. Compartilhar libera consulta aos demais corretores. Essa revisão substitui a decisão anterior sobre abertura sob demanda e consulta privada exclusiva do criador e administrador.

### Régua, pins e vista da rua

O mapa começa em satélite no pin central da Garcia. A régua mostra a distância entre vértices consecutivos. Após marcar pelo menos três vértices, clicar novamente em um vértice anterior fecha e salva a área. A área nova começa vermelha, com preenchimento a 100%. Contornos do Earth conservam as cores de linha e preenchimento. A ficha permite registrar os dados apresentados no balão, inclusive valor, proprietário, captador e descrição.

Ver rua procura cobertura próxima ao centro do mapa. O CRM reserva um evento antes de criar o visualizador e o reutiliza na tela. A contagem mensal usa o fuso do Pacífico. O administrador recebe avisos no painel aos 4.000 eventos e a cada 100 até 5.000. A partir de 5.000, o servidor bloqueia novas reservas. A contagem local não inclui outros sistemas da mesma conta Google. Reservas feitas antes de uma falha de inicialização são conservadas para não subestimar o consumo.


## Revisão confirmada e implementada em 06/11/2026

- Imóveis apresenta áreas disponíveis; Arquivo apresenta áreas negociadas. O controle “Exibir imóveis” do Arquivo acrescenta o estoque disponível, identificado como “Imóvel atual”, mantendo os registros históricos.
- A seleção de uma área nos catálogos limita os imóveis aos pontos dentro do contorno, com resumo, medidas e ligação direta à ficha do Mapeamento. Os filtros rápidos de venda, aluguel e temporada compartilham a seleção com os filtros avançados.
- Para cadastrar vínculos, o imóvel precisa ter coordenadas dentro ou a até 50 metros da borda. Essa tolerância serve ao cadastro; o filtro visual pelo contorno usa somente o interior e a borda.
- A ficha edita vínculos em rascunho. Somente Salvar confirma ficha e vínculos juntos. Criar um imóvel a partir da área retorna à edição da ficha, preservando temporariamente o rascunho; o novo cadastro de imóvel existe independentemente de salvar seu vínculo.
- Proprietários e captadores vêm de cada imóvel, em apresentação somente de leitura. Valor utiliza máscara monetária; cores da linha e do preenchimento são independentes.
- Negociar uma área significa vendê-la. A gestão informa data, comprador e valor individual de todos os imóveis vinculados. A operação reutiliza o fechamento existente e é atômica: conflito, imóvel indisponível ou dado inválido desfaz todo o conjunto. Os imóveis vendidos saem da publicação e geram registros no Arquivo, sem substituir os preços anunciados.
- Ficha vazia permanece abaixo do mapa. O balão separa descrição e dados, e as medidas são alinhadas às linhas pelo lado exterior. Pins comuns são vermelhos; o da Garcia mantém a identificação própria.
- Street View permanece desativado pela configuração enquanto o faturamento Google estiver adiado. Os controles estão disponíveis, mas não reservam eventos nem abrem o serviço nessa condição.
