# Cadastro e ficha — 27/09/2026

## Entregue

- Menu à esquerda, largura preservada; fonte dos fatos dos cartões de 9 para 12,6 px (+40%); título alternativo `Tipo cód. referência`.
- Ficha em cinza claro, fontes maiores, status e modalidade junto ao título, permuta, responsáveis, localização e documentos.
- Galeria principal com altura +10%; largura máxima da ficha de 1400 para 1750 px (+25%), respeitando a tela. Visualização ampliada ocupa a tela inteira, com título e fechamento sobre a imagem. Miniaturas sobrepostas ficam discretas até hover/foco; visíveis em telas de toque. Setas, teclado e gestos preservados.
- Preços por modalidade, preço por m² e médias do bairro/cidade. Comparáveis são anúncios disponíveis do mesmo tipo, dentro da permissão do usuário, excluindo o imóvel atual. Sem amostra não se inventa valor. Terrenos priorizam área do terreno; os demais usam área útil e, na ausência, construída/total.
- Qualidade ponderada: fotos 20, endereço 15, valores 15, cômodos 12, descrição 8, área 8, título 5, proprietário 5, características 5, IPTU 4, condomínio 3. Percentual normalizado pelos critérios aplicáveis. Mostra apenas pendências. Suítes não são contadas novamente como quartos/banheiros. A contagem avalia quantidade, não conteúdo visual das fotos.
- Documentos PDF: anexar, baixar e remover; até 10 MB por arquivo e 50 arquivos por imóvel. Armazenamento no PostgreSQL local, incluído no backup do banco. Fotos permanecem no armazenamento existente. Documentos ficam restritos à gestão e ao corretor criador; download de contrato é exclusivo de administrador/gerente, conforme a matriz original.
- Qualidade documental considera ficha e inteiro teor, termos da modalidade, overlay para terreno e contrato quando vendido/alugado. “Outros” e documentos fora do contexto ficam opcionais.
- Histórico em contextos de imóvel, clientes e documentos. A coluna de clientes indica o módulo ainda não conectado; não gera atividades fictícias.
- Cadastro dividido em seis blocos, campos contextuais, proximidades, orientação solar, áreas, responsáveis, visitas/chaves, notas privadas, encargos e divulgação. Preferências de divulgação persistem; metadescrição é gerada no servidor.
- Dados operacionais privados não são expostos a outro corretor, Marketing ou Financeiro. Pedidos de edição guardam somente os campos complementares solicitados, sem copiar notas privadas para o snapshot acessível ao solicitante.
- Arquivo como eventos históricos separados do cadastro físico. Pode ter vários eventos vinculados a um imóvel e endereço reduzido (bairro/cidade/UF). Novo cadastro: selecione Arquivo = Sim; consulte/edite na opção Arquivo do menu.

## Integrações e decisões

- Google Maps nativo e pino editável preparados. Exigem `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`; `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` é opcional no desenvolvimento (fallback demonstrativo). Não houve contratação nem ativação de cobrança. Rota e cópia de endereço funcionam independentemente do mapa embutido.
- Latitude/longitude permanecem no banco e em uma seção manual recolhida: são úteis para importar/coordenar imóveis e corrigir o ponto sem serviço configurado. O pino é a interação principal com o mapa habilitado. Plus Code não foi implementado e não substitui o armazenamento das coordenadas.
- Métricas geral/mensal de visualizações e contatos usam “—” enquanto os canais não estiverem conectados. Publicar/exibir valores são preferências locais, não confirmação de publicação externa.
- Destaque permanece bloqueado enquanto a cota do integrador for desconhecida. Não presume saldo zero nem fabrica “cota excedida”.
- Regra de características combina tipo e uso residencial/comercial/misto/rural. Alterar contexto não apaga silenciosamente opções incompatíveis: é preciso revisá-las.
- O campo comercial é exibido como “Cômodos” e preserva a chave existente `quartos`; `suites` continua independente para não corromper dados.
- Endereço padrão exige logradouro, bairro, cidade, UF e CEP. Número e complemento opcionais. Registros antigos incompletos podem receber alterações em outros campos; editar o endereço exige completá-lo.
- Arquivo nesta entrega: criação/edição manual. Geração automática ao fechar negócios e relatórios históricos continuam pendentes do fluxo de fechamento. Não convertemos imóveis existentes em eventos sem data/preço confirmados.

## Validação e preservação

- Migração 011 aplicada após backup integral com pg_dump.
- Conteúdo dos campos anteriores verificado por hashes antes/depois: 83 imóveis, 1.172 fotos, 53 contatos, 91 vínculos de proprietários, 2 usuários preservados.
- 47 testes automatizados aprovados: regras, permissões, documentos, Arquivo, qualidade, atributos, comparáveis, autenticação e funcionalidades anteriores.
- ESLint e compilação de produção aprovados. Smoke Next + Express + PostgreSQL em schema descartável.
- Revisão no navegador: listagem com menu à esquerda, formulário e criação de imóvel na base de testes; galeria ampliada, avanço por teclado e retorno com Escape; ficha em desktop e viewport de 390 px. Sem erros de JavaScript durante essa revisão. O aviso de Google Maps foi corrigido para ficar contido no card.
- Google Maps real, cotas e métricas de portais não validados por ausência das respectivas configurações externas.

Referência técnica do pino: [Google Maps — marcadores arrastáveis](https://developers.google.com/maps/documentation/javascript/advanced-markers/draggable-markers).
