# Revisão da interface — 27/09/2026

## Implementado

- Catálogo inicia em Disponíveis. Outros status são selecionados nos filtros avançados; limpar filtros retorna ao padrão.
- Cards sem a linha redundante de código/tipo, com título alternativo para títulos vazios e sem repetir o nome do prédio no endereço.
- Preços com destaque maior, sem prefixo Venda. Locação e temporada conservam a indicação de período para evitar ambiguidade quando há mais de uma finalidade.
- Etiquetas coloridas e compactas para situação e finalidades, expansíveis por mouse ou foco de teclado.
- Espaçamento dos cards reduzido, preservando áreas, quartos, suítes, banheiros e vagas.
- Barra superior retirada; perfil na lateral direita e Sair como último controle da lateral. Adaptação móvel mantida.
- Busca e filtros avançados mantidos na URL e no contexto da aba para voltar da ficha. Entrar em outros módulos ou sair da sessão limpa o contexto de retorno. Links de voltar, menu Imóveis e marca usam esse retorno dentro do fluxo do imóvel.
- Botões Voltar aos imóveis e Editar mídia maiores; legenda Galeria do imóvel removida.
- Galeria: esquerda 25% anterior, centro 50% ampliar, direita 25% próxima. Visualizador modal com miniaturas, setas, teclado, Escape, foco confinado pelo diálogo nativo e gestos de deslizar.
- Fotos ampliadas preservam proporção, sem recorte. URLs importadas no formato Google identificado solicitam versão de 1600px, com retorno à URL cadastrada se a maior falhar. Uploads locais e URLs assinadas não são modificados.

## Diagnóstico da resolução

Uma foto real da amostra foi medida: a URL cadastrada entregou 512 × 256 pixels (73.340 bytes), enquanto a versão solicitada em 1600px entregou 1600 × 800 (425.742 bytes). Isso confirma uma limitação da resposta padrão do servidor naquela amostra, não uma redução feita no upload local. Nenhuma URL do banco foi sobrescrita.

Referência de dimensionamento do mesmo domínio: [documentação do Google](https://developers.google.com/people/image-sizing). O uso neste acervo foi conferido pela comparação acima; a resolução disponível depende de cada arquivo de origem.

## Verificação e limites

- 34 testes existentes da API e integração passaram; mais 2 testes passaram para título/endereço e tratamento de URLs de fotos.
- Teste HTTP das páginas, sessão, permissões, edição e mídia passou em banco temporário.
- Compilação e ESLint verificados.
- Conferência visual interativa desta revisão pendente: o navegador integrado estava indisponível e a lista de navegadores retornou vazia nesta sessão. Interações de hover, retorno dos filtros, teclado e tamanho final devem receber essa conferência quando o navegador estiver disponível.
- Não houve alteração dos dados reais nem nova migração nesta revisão. Cópias dos arquivos alterados estão no workspace em work/backup-27.

## Pendências que continuam

- Ativar Google Maps quando a chave e o serviço forem configurados; validar o fluxo real de mapa. Nenhuma contratação foi feita.
- Integração efetiva de publicação, retirada e métricas do Grupo OLX. As preferências atuais continuam sendo apenas intenções, com indicação na tela.
- Reformulação adicional dos formulários de criação/edição e novos detalhes da ficha: aguardam os próximos apontamentos do usuário.
- Persistência da posição de rolagem e enquadramento do mapa ao retornar: melhoria futura; esta revisão preserva a busca e os filtros avançados.
- A qualidade das fotos externas ainda depende do arquivo disponível no servidor de origem; solicitar versão maior não recupera detalhes inexistentes no original.
