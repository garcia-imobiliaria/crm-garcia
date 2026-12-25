# Vistorias de entrada e saída

A mesma ficha em branco serve para entrada e saída. A avaliação (Excelente/Bom/Ruim e observações) é preenchida durante a visita. Esta etapa não registra avaliações digitais nem modifica contratos assinados.

Na ficha de um contrato de locação ou temporada, a gestão encontra “Adicionar características”, “Visualizar”, “Download Excel” e “Download PDF”. O editor utiliza as permissões normais do imóvel e altera apenas o inventário; não substitui endereço, proprietários ou dados operacionais. O formulário completo do imóvel também possui as quantidades de ambientes.

## Contagem e modelos

- Quartos incluem suítes. Banheiros incluem os banheiros das suítes e lavabos. Os totais não são somados novamente.
- Suíte e seu banheiro aparecem consecutivamente, identificados pelo mesmo nome (numerado apenas quando houver mais de uma suíte). Os ambientes seguem em uma única planilha, com continuação automática entre páginas.
- Há modelos residenciais de casa, apartamento, flat e kitnet, mobiliados ou não, e modelos comerciais de casa e loja. Outros tipos retornam uma indicação de que falta modelo.
- Cada bloco termina com três linhas livres. As avaliações usam quadradinhos vazios para preenchimento à mão.
- Nos imóveis mobiliados, a mobília é distribuída por ambiente no editor. Itens típicos de cozinha são sugeridos quando existe uma única cozinha. Camas e sofás são sugeridos somente quando há um único ambiente compatível; itens de localização ambígua aguardam seleção explícita. Itens sem ambiente não são impressos. Imóveis não mobiliados usam a ficha padrão, sem mobília adicional.
- Características de condomínio, Infraestrutura e Área(s) Comum(ns) não entram no editor nem na vistoria da unidade, mesmo importadas com categoria de imóvel. As quantidades cadastradas prevalecem sobre os indicadores de presença dos ambientes.

## Implementação

O catálogo de itens em `packages/domain/modelos/vistorias/referencias.json` foi extraído dos quatro arquivos Excel fornecidos pela imobiliária. Os estilos, fontes, bordas, medidas e verde #3AAA35 foram extraídos dos modelos originais, assim como a logo. Identificação e logo aparecem apenas no início; nas páginas seguintes repete-se somente a linha de títulos da tabela. A numeração é contínua, incluindo as três linhas livres de cada ambiente.

A planilha dinâmica é gerada localmente como OOXML, editável, sem macros ou fórmulas. O PDF usa o conversor e o cache privado já utilizados para contratos. O servidor de produção precisa ter o LibreOffice com o Calc (`libreoffice-calc-nogui`): só com o Writer, o PDF da vistoria responde 503.

A rota `GET /contratos/:id/vistoria/:formato` aceita `xlsx` e `pdf`; `visualizar=1` serve o arquivo inline. A autorização verifica o contrato, imóvel e participantes antes da geração, inclusive quando o PDF já está em cache. O conteúdo usa os dados atuais do imóvel; alterações do inventário geram um novo arquivo.

As características de ambientes nomeiam os blocos (por exemplo, Sala de TV), sem aparecerem como itens. Varandas e terraços têm contagens separadas. As linhas dos itens têm aproximadamente 10% a mais de altura, avaliações usam bordas de células da altura da linha e não há faixa extra antes do próximo ambiente; as três linhas livres continuam presentes.

O card de documentos apresenta vistoria base, entrada e saída em três colunas na mesma linha. Entrada e saída exibem somente o arquivo anexado mais recente; sem anexo, mostram a pendência. A vistoria base aparece uma única vez, com visualização e downloads Excel/PDF. O envio aceita PDF/Word de até 10 MB; os anteriores continuam no histórico. As categorias contrato, administração, vistoria de entrada e vistoria de saída são independentes (migração 023). Em venda somente contrato é permitido. O histórico mantém também as versões geradas pelo sistema.

Locações externas passam pelo mesmo formulário das locações geradas: garantia, partes, datas, valores, inclusões e condições. Os dados antigos e o arquivo anexado são preservados; a edição de metadados não reescreve o conteúdo de documentos externos. Os dados de gestão importados permanecem sob controle do servidor.

Flats e kitnets utilizam a estrutura de apartamento, preservando o tipo no título e os ambientes cadastrados. A altura das linhas usa a grade de 0,25 ponto do Excel/LibreOffice; as caixas mantêm tamanho padrão, com a borda dentro da linha, inclusive antes das faixas verdes. A logo mantém sua proporção e as margens internas originais.

A distribuição é salva em `dados_complementares.vistoria_mobilia`, com identificadores estáveis por ambiente. A seleção de um item novo no ambiente também o cadastra nas características do imóvel. O retorno do editor inclui o contrato selecionado na URL e carrega sua ficha no servidor, preservando as permissões de acesso.

### Correções do inventário e da navegação (23/10/2026)

- “Adicionar características” abre o editor dentro de `/contratos?modalidade=...&contrato=...&vistoria=1`. Voltar, cancelar e salvar mantêm o contrato selecionado. Solicitações sujeitas a aprovação também retornam à seleção com aviso.
- Vistoria base, entrada e saída ficam na mesma linha. Sem anexo, o texto é “Anexe documento”.
- A condição mobiliado reconhece também as características importadas do Imobzi. Desmarcar o controle no editor remove essas marcas contraditórias ao salvar; nenhum dado existente é alterado só por abrir a tela.
- Os móveis são escolhidos dentro das seções abertas de cada ambiente. A cozinha é inferida dos eletrodomésticos quando a contagem não foi informada. Camas e sofás só recebem uma sugestão automática quando existe um único quarto/suíte ou sala, respectivamente; escolhas já salvas prevalecem.
- Garagens e vagas não integram o editor de inventário nem a planilha. A quantidade de vagas do cadastro do imóvel permanece preservada.
