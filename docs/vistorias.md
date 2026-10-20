# Vistorias de entrada e saída

A mesma ficha em branco serve para entrada e saída. A avaliação (Excelente/Bom/Ruim e observações) é preenchida durante a visita. Esta etapa não registra avaliações digitais nem modifica contratos assinados.

Na ficha de um contrato de locação ou temporada, a gestão encontra “Adicionar características”, “Visualizar”, “Baixar Excel” e “Baixar PDF”. O editor utiliza as permissões normais do imóvel e altera apenas o inventário; não substitui endereço, proprietários ou dados operacionais. O formulário completo do imóvel também possui as quantidades de ambientes.

## Contagem e modelos

- Quartos incluem suítes. Banheiros incluem os banheiros das suítes e lavabos. Os totais não são somados novamente.
- Suíte e seu banheiro ficam na mesma folha, identificados pelo mesmo número.
- Há modelos residenciais de casa e apartamento, mobiliados ou não, e modelos comerciais de casa e loja. Outros tipos retornam uma indicação de que falta modelo.
- Cada bloco termina com três linhas livres. As avaliações ficam vazias.
- Equipamentos selecionados sem localização específica ficam no bloco de equipamentos. Não se presume que um eletrodoméstico exista em todos os cômodos.
- Características cadastradas como condomínio não entram na vistoria da unidade. As quantidades cadastradas prevalecem sobre os indicadores de presença dos ambientes.

## Implementação

O catálogo de itens em `apps/api/modelos/vistorias/referencias.json` foi extraído dos quatro arquivos Excel fornecidos pela imobiliária. A planilha dinâmica é gerada localmente como OOXML, editável, sem macros ou fórmulas. O PDF usa o conversor e o cache privado já utilizados para contratos. O servidor de produção precisa ter LibreOffice disponível em `LIBREOFFICE_BIN`.

A rota `GET /contratos/:id/vistoria/:formato` aceita `xlsx` e `pdf`; `visualizar=1` serve o arquivo inline. A autorização verifica o contrato, imóvel e participantes antes da geração, inclusive quando o PDF já está em cache. O conteúdo usa os dados atuais do imóvel; alterações do inventário geram um novo arquivo.
