# Fechamento e Arquivo — 28/09/2026

Na ficha, em Ajustes rápidos, administrador/gerente pode abrir **Registrar fechamento**. O formulário confirma modalidade, data e valor efetivo (mensal no caso de locação). Esses dados não são inferidos a partir do anúncio.

- Uma transação cria o evento no Arquivo e altera o status para Vendido/Alugado. O preço anunciado permanece intacto; o preço efetivo é gravado no evento histórico.
- A divulgação local no site e portais é desmarcada. A interface lembra que a retirada externa ainda é manual enquanto não houver integração.
- Fechamento exige imóvel ativo, disponível/em negociação e modalidade habilitada. Datas inválidas/futuras e valores inválidos são rejeitados.
- Bloqueio do registro durante a operação e conferência da versão impedem duplicidade por envio simultâneo e confirmação sobre cadastro desatualizado.
- Para um novo ciclo, o imóvel pode voltar a Disponível e posteriormente receber outro fechamento. O evento anterior permanece preservado.
- Histórico da ficha apresenta eventos, datas e valores para gestão e corretor criador. Notas privadas e dados de responsáveis não são copiados para o Arquivo.
- Transições para Vendido/Alugado em imóveis existentes passam pelo fluxo de fechamento; atualização direta/pedido de edição não contorna a confirmação. Cadastro inicial de situações antigas e Arquivo manual continuam disponíveis, sem inventar eventos retrospectivos.

Não foi necessária migração nem alteração dos registros reais existentes. Testes usam schemas temporários.

Validação: 48 testes API/regras/integração aprovados; ESLint completo e dos arquivos alterados sem erros; build de produção aprovado; smoke Next + Express + PostgreSQL com fechamento pela rota do painel, ficha e página do evento aprovado. Não realizada revisão visual interativa desta pequena extensão do formulário.

Graphify utilizado para localizar relações de Arquivo, rotas, validação e montagem da ficha. Índice atualizado ao concluir. Sem percentual de economia de tokens medido.

Próximas pendências: gestão completa de clientes/proprietários; leads, funil e agenda; site público; conexão e validação de Google Maps/Grupo OLX; prontidão de segurança e operação. A Fase 1 ainda não está concluída.
