# Vitrine pública Garcia

Implementada em `/site`, com ligação “Abrir site público” no rodapé do menu do CRM. Usa os cadastros reais; nenhum imóvel foi marcado para publicação automaticamente.

Inclui busca por bairro/cidade/código, modalidade, tipo e quartos, paginação, galeria ampliada com teclado e miniaturas, características e contato pelo WhatsApp **(83) 99896-5113**. O contato abre uma mensagem pronta, identificando o imóvel; não envia mensagens automaticamente nem grava um lead no CRM. Agendamento de disponibilidade e captação por formulário ficam para a próxima etapa.

Somente cadastros ativos, disponíveis ou em negociação, marcados com “Publicar no site” aparecem. Preços obedecem às preferências de divulgação; endereço exato, coordenadas, contatos de proprietários e notas internas são excluídos da resposta pública. Fotos locais só são servidas enquanto vinculadas a imóvel elegível. Ocultar um cadastro remove também sua página pública e o acesso público às fotos locais.

## Executar

Iniciar a API e o Next normalmente. `/site` usa `API_URL`, sem exigir sessão e sem encaminhar cookies do CRM. O painel continua em `/`. A revisão desta entrega usa API `3010` e web `3011` para não interromper os servidores locais anteriores.

## Antes da publicação no domínio

Definir roteamento entre vitrine e subdomínio do CRM, configurar URL canônica, sitemap e liberar indexação (a prévia está com `noindex`). Confirmar textos institucionais, identificação profissional e política de privacidade reais. Migrar fotos para armazenamento persistente e conferir os links externos importados. Nenhum DNS ou serviço externo foi alterado nesta entrega.
## Revisão institucional e mapas — 07/10/2026

- Cabeçalho ampliado, menu A empresa, Quem somos e Política de privacidade. Rodapé sem acesso da equipe, com telefone fixo, WhatsApp, e-mail, endereço e CRECI fornecidos pelo responsável.
- Paleta conferida no site anterior: verde `#3cac34`, verde-claro `#abd393`, bege `#f1ede8` e cinza `#424242`. Tons mais escuros de verde preservam a legibilidade de textos e botões.
- História resumida a partir de https://www.garciaimoveis.com.br/quem-somos : fundação em 1977 e atuação na Paraíba. Não foram reaproveitadas promessas de serviços digitais que esta vitrine ainda não oferece.
- Política reescrita para o funcionamento atual, consultando https://www.garciaimoveis.com.br/politica-de-privacidade . Mapas carregam automaticamente; WhatsApp não envia mensagem automaticamente. Rever fornecedores e conservação de dados ao configurar a hospedagem definitiva.
- Instagram extraído do site oficial: https://www.instagram.com/garciaimobiliaria .
- Regiões calculadas no servidor por uma grade fixa de 0,01 grau. O navegador recebe apenas o centro da célula e raio aproximado de 900 m, nunca coordenadas exatas. Não usar média dos imóveis nem deslocamento aleatório por consulta. Cadastro sem coordenadas não recebe localização inventada.
- O mapa usa somente `roadmap`, sem satélite ou Street View. A seleção de uma área filtra a lista; Visão geral remove essa seleção, preservando os filtros de busca.
- Tipos do filtro vêm do acervo publicado e são comparados sem diferenças de caixa/acentos. Filtros se combinam, e novas buscas reiniciam a paginação.

## Ajustes de 08/10/2026

Menu A empresa fecha ao clicar fora, escolher um link ou pressionar Esc. Visão geral reenquadra as regiões e remove a seleção regional. Legenda auxiliar removida, mantendo atribuições do Google.

Ficha do CRM inclui cartão de link público entre ajustes rápidos e corretor responsável. Somente imóveis elegíveis exibem ações de abrir/copiar. Por padrão o link usa a origem atual; ao separar hospedagens, configurar NEXT_PUBLIC_SITE_URL com a origem pública (sem /site) antes do build. Links localhost não ficam acessíveis a clientes externos.
