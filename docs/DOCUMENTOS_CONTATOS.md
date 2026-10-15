# Documentos de contatos

Card expansível na ficha do contato, com categoria (RG/CNH, comprovante de residência, comprovante de renda, outros), PDF e imagens JPEG/PNG/WebP até 10 MB, limite de 50 anexos por contato, visualização em nova aba e download.

## Acesso e armazenamento

Arquivos e metadados ficam na tabela `contato_documentos` do PostgreSQL, fora das pastas públicas e do Git. A API verifica sessão, perfil e acesso ao contato em todas as operações, inclusive na leitura direta por URL. Administrador e gerente têm acesso; o corretor segue a regra de acesso a contatos (criador, contato compartilhado sem bloqueio ou privado liberado a ele, ver [CONTATOS_COMPLETOS.md](CONTATOS_COMPLETOS.md)). Marketing e financeiro não têm acesso.

O servidor valida formato e tamanho, conta os anexos com o contato travado (envios simultâneos não passam do limite) e não devolve o conteúdo na listagem. O download usa `attachment`, `no-store`, `nosniff` e CSP restritiva (`default-src 'none'; sandbox`). Inclusão, consulta e exclusão entram no histórico do contato, com usuário e horário. Não há reconhecimento de documentos, análise de renda nem envio a fornecedores externos.

## Envio

No cadastro de um contato novo, os documentos escolhidos são enviados depois que o contato é salvo; se um envio falhar, o contato já criado é mantido e salvar de novo repete só o que faltou. Na edição, o card de documentos tem categoria, arquivo e o botão **Anexar documento**. Na ficha, os cards permitem visualizar, baixar e excluir (com confirmação).

## Guarda

A política definida pela imobiliária exclui documentos após 45 dias contínuos sem vínculo com imóvel (proprietário em `imovel_proprietarios`, captador, corretor ou vínculo em `contato_imoveis`). Um vínculo atual suspende a contagem; a remoção do último vínculo inicia novo prazo. A API verifica os documentos vencidos ao iniciar e a cada hora; cada exclusão automática entra no histórico. Esta regra é uma decisão operacional, não um prazo legal.

Excluir remove o conteúdo do banco ativo e mantém o registro da operação sem o arquivo. Cópias baixadas e backups anteriores têm ciclo próprio de retenção. Esta entrega não adiciona criptografia própria ao conteúdo do banco nem antivírus; a validação da assinatura do formato não é varredura antimalware.
