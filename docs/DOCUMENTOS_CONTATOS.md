# Documentos de contatos

Primeira entrega em 09/10/2026. Card expansível na ficha do contato, com categoria, PDF e imagens JPEG/PNG/WebP até 10 MB, limite de 50 anexos, visualização de imagens e PDF em nova aba e download. Informações do contato em duas colunas, com adaptação para telas estreitas.

## Acesso e armazenamento

Arquivos e metadados ficam na tabela `contato_documentos` do PostgreSQL local, fora das pastas públicas e do Git. A aplicação verifica sessão, perfil e acesso ao contato em todas as operações, incluindo leitura direta por URL. Administrador e gerente têm acesso; corretor segue a regra de contatos sob sua responsabilidade ou vínculos autorizados. Marketing e financeiro não recebem acesso.

O servidor valida formato e tamanho, limita a quantidade sob bloqueio transacional e não expõe conteúdo binário na listagem. Download usa attachment, no-store, nosniff e CSP restritiva. Inclusão, consulta do arquivo e exclusão geram histórico com usuário e horário. Não há reconhecimento de documentos, análise automática de renda nem envio a fornecedores externos.

## Finalidade e guarda

Upload disponível apenas na edição do contato, com categoria e arquivo. Na ficha, cards compactos permitem visualizar em nova aba, baixar e excluir com confirmação.

A política definida pela imobiliária exclui documentos após 45 dias contínuos sem vínculo com imóvel. Um vínculo atual suspende a contagem; a remoção do último vínculo inicia novo prazo. Documentos existentes sem vínculo recebem prazo a partir da migração, sem exclusão retroativa. A API verifica documentos vencidos ao iniciar e a cada hora enquanto estiver em execução. Esta regra é uma decisão operacional, não um prazo legal universal.

Excluir remove o conteúdo do banco ativo e mantém o registro da operação sem o arquivo. Cópias baixadas e backups anteriores têm ciclo próprio de retenção. Proteger disco e backups, revisar permissões e configurar HTTPS antes de disponibilizar em rede. Esta entrega não adiciona criptografia própria ao conteúdo do banco nem antivírus; validação de assinatura de formato não é varredura antimalware.

## Contratos

Iniciado o serviço `participantesContrato.js`, com concordância de papel, gênero e número e organização de assinaturas em linhas por participante/casal. Coberto por testes de grupos femininos, masculinos/mistos, cônjuge ausente e tratamento não informado. É uma base de código ainda sem editor de contratos e sem geração final de Word/PDF. Modelos, valores e qualificações completas serão integrados na próxima etapa; originais com dados pessoais permanecem fora do Git.


