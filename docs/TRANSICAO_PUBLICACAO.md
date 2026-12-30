# Publicação Garcia Imóveis — situação em 07/10/2026

Confirmado pelo proprietário: domínio **garciaimoveis.com.br**, registrado no **Registro.br**. O **Imobzi** envia os anúncios atuais ao Grupo OLX. O CRM está em desenvolvimento local; a vitrine pública para clientes ainda será construída.

> **Atualização de 24/11/2026:** a assinatura do Imobzi não é paga há cerca de dois meses e a API dele não responde mais. Falta confirmar se os anúncios e o site atual continuam no ar. O passo 5 depende disso.

## Destinos propostos

- `garciaimoveis.com.br` e `www`: vitrine pública após homologação.
- `crm.garciaimoveis.com.br`: painel autenticado. A hospedagem de produção ainda será decidida (D1 revista em 23/11/2026). Até lá, prévias e homologação rodam na Vercel e no Neon com dados anonimizados (`deploy/RUNBOOK.md`).
- PostgreSQL gerenciado e fotos em armazenamento de objetos (F-02), com backup diário (F-06).
- Fotos públicas da vitrine e do feed: armazenamento público próprio, a definir no M3.

Não é necessário comprar outro domínio. Durante a transição, usar endereço de homologação da hospedagem. Verificar onde estão os servidores DNS autoritativos: estar registrado no Registro.br não significa necessariamente que o DNS seja administrado lá. Preservar registros de e-mail (MX, SPF, DKIM e DMARC).

## Preparação implementada

- API aceita `DATABASE_URL`, mantendo as variáveis locais; `DB_SSL=true` ativa TLS com validação de certificado e `DB_SSL_CA` permite CA fornecida pelo provedor.
- Web: `bun run build` e `bun run start:production` usam a porta de produção do ambiente. O comando local antigo permanece disponível.
- Feed no domínio do site: `/integracoes/grupo-olx.xml?token=SEGREDO`. Desativado enquanto `OLX_FEED_TOKEN` não tiver pelo menos 32 caracteres. Gerar um segredo aleatório exclusivo ao ativar; fornecer a URL somente ao integrador. Configurar logs da hospedagem para não registrar a query string.
- O feed utiliza o mesmo mapeamento e validação da conferência privada do CRM. O imóvel com pendência fica de fora; sem nenhum pronto, responde 503, sem expor os detalhes internos. A conferência autenticada mostra os erros.

## Ordem de execução

1. Escolher hospedagem e confirmar conta, região, PostgreSQL, armazenamento persistente, backups e preço. Nenhum serviço foi contratado.
2. Construir a vitrine: busca, filtros, página do imóvel, fotos, contato/captação e documentos de privacidade. A API pública deverá fornecer apenas campos autorizados; contatos de proprietários e notas internas nunca entram nessa resposta.
3. Publicar ambiente de homologação com segredos configurados no provedor. Migrar uma cópia do banco e fotos; conferir totais, permissões e restauração de backup.
4. Resolver as pendências da conferência OLX: contato público, fotos acessíveis por HTTPS, tipos, características, valores e descrições. As fotos guardadas saem pelo site, em JPEG, enquanto o imóvel está no site ou marcado para o portal.
5. Conferir IDs dos anúncios atuais do Imobzi com os IDs do novo feed e cotas contratadas. Solicitar ao Grupo OLX o procedimento de substituição do integrador e homologação da URL. Evitar dois integradores escrevendo simultaneamente no mesmo acervo.
6. Testar inclusão, atualização, venda + aluguel, retirada e relatório de importação antes da troca definitiva. O feed não recebe leads: webhook de leads é uma etapa separada.
7. Após aprovação, trocar o integrador e validar os resultados no Canal Pro. Só então substituir a vitrine pelo novo site no DNS, mantendo possibilidade de retorno.

## Acessos ainda necessários

Conta de hospedagem após escolha; conta do Grupo OLX/Canal Pro para homologação e troca do integrador; painel DNS somente no momento da publicação aprovada. Nenhum DNS, contrato ou anúncio externo foi alterado nesta preparação.

Referência oficial: https://developers.grupozap.com/feeds/integration.html — a leitura do feed ocorre aproximadamente a cada 12 horas; o envio de uma alteração no CRM não equivale à sua publicação imediata.
