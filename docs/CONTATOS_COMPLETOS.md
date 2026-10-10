# Cadastro completo de contatos

Atualizado em 09/10/2026.

- Formulário compacto, nome completo, sexo, endereço, conta bancária/Pix e até 10 telefones com DDI. O primeiro telefone mantém compatibilidade com as telas existentes. Números adicionais também são protegidos contra duplicidade entre contatos.
- Vínculos pessoais ficam em uma tabela única entre os dois contatos. São consultados em ambas as fichas e removidos dos dois lados. O rótulo explicita a direção (por exemplo, quem é pai de quem). Inclusão e remoção são imediatas e registradas no histórico, como os documentos.
- Papéis não são gravados pelo formulário/API de edição. Proprietário, captador, corretor e vínculos com imóveis são derivados dos cadastros. Leads existentes permanecem reconhecidos. A entrada automática de leads OLX/site e a confirmação de inquilino por contrato precisam ser conectadas aos respectivos módulos; o vínculo de inquilino atual ainda é o vínculo cadastrado no CRM.
- Contatos novos no formulário completo podem ser compartilhados ou privados. A migração mantém contatos existentes privados e preserva os acessos anteriores dos corretores vinculados. Cadastros simplificados continuam privados por padrão.
- Administrador, Gerente e criador mantêm acesso. Compartilhados ficam acessíveis aos corretores, salvo bloqueados; privados somente aos selecionados. Marketing e Financeiro continuam sem acesso ao módulo. Os controles também se aplicam aos documentos e seletores de imóveis.
- Apenas gestão e criador alteram acesso e dados bancários; dados bancários não são retornados aos outros corretores autorizados a consultar o contato.

Validação: testes integrados de duplicidade, privacidade, dados bancários e reciprocidade; build/lint e conferência visual com dados fictícios.

## Ajustes do formulário em 10/10/2026

Seletores de pessoa e sexo compactos; país/DDI com bandeira e máscara brasileira. Endereço compartilhado entre contatos e imóveis, com consulta automática por CEP e sugestões do Google durante a digitação, com seleção por clique ou Enter. Endereços existentes são preservados ao abrir a edição. Sugestões usam Places API (New), via servidor, com sessão por busca e limite por usuário. GOOGLE_PLACES_API_KEY é opcional; sem ela utiliza GOOGLE_GEOCODING_API_KEY. A chave atual respondeu HTTP 200 em consulta de um endereço público. O usuário confirma a sugestão antes do preenchimento dos campos associados e pode completar dados manualmente.

Conta bancária e Pix são seções independentes. A lista pública de bancos da BrasilAPI fica salva em web/lib/bancos.json para pesquisa local. Conta corrente/poupança e tipo de chave Pix têm seletores. A chave Pix é validada no formulário conforme o tipo escolhido.

Documentos podem ser selecionados antes da criação e enviados após salvar o contato. Se um upload falhar, o ID já criado é preservado para repetir sem criar outro contato. Foto JPEG/PNG/WebP de até 2 MB fica em contato_fotos, com verificação de acesso em leitura, envio e remoção.

Cards mostram PF/PJ, nome e telefone ou e-mail, com foto quando houver. Alertas do formulário aparecem em vermelho no topo, com marcação nos campos identificados.

Validação: 45 testes de integração, build, lint, sintaxe e teste integrado Next/Express. A conferência visual final ficou pendente porque nenhum navegador estava disponível na sessão.

Refinamento final: foto retangular no início, CPF/RG antes dos telefones, remoção dos papéis do formulário, país por bandeira, banco pesquisável, máscaras de Pix e controle de privacidade ao final. Agência de cinco dígitos recebe separador antes do último dígito; conta sem separador recebe hífen antes do dígito final, preservando os zeros e separadores já informados. Não calcula nem inventa dígitos bancários. Documentos têm botão colorido e categoria compacta.

Validação desta revisão: 26 testes unitários, 45 integrados, smoke web, build e lint aprovados. A conferência visual em navegador segue pendente.

## Lista com ficha lateral e bandeiras SVG

A listagem mantém duas colunas de cartões no desktop e carrega a ficha selecionada na área lateral sem navegação. Respostas antigas são descartadas ao alternar rapidamente de contato. O formulário completo permanece em página própria, centralizado com largura máxima de 1160px e título no padrão dos imóveis. Cartões usam metade do espaçamento anterior.

245 países/territórios e códigos telefônicos de libphonenumber-js; bandeiras SVG de country-flag-icons copiadas em web/public/flags, com licença incluída, sem dependência de emojis ou CDN. Nomes em português e busca por país/DDI. Prefixos compartilhados são inferidos pelo número na reabertura; números ainda incompletos podem não distinguir países que compartilham o mesmo DDI.

Build e smoke web aprovados, incluindo estado vazio da ficha e entrega das bandeiras. Conferência visual impedida pela política de segurança do navegador nesta sessão.

Refinamento da ficha: informações, documentos, imóveis vinculados, vínculos pessoais/empresas e histórico em sequência única. Botão de edição no cabeçalho. Cadastro incorporado ao histórico. Foto de seleção 90×120 (3:4), somente ícones visíveis. Distância lista/ficha 9px; espaçamento interno dos cartões 2px. Controle de acesso lista também gestores e responsável com acesso permanente, sem permitir revogar privilégios definidos no servidor; corretores continuam selecionáveis com gravação no botão Salvar.

Foto: seleção abre diálogo nativo com arraste, zoom e controles de posição acessíveis por teclado. Confirmação gera JPEG 600×800, com limite de 2 MB, enviado somente ao salvar o contato; cancelar preserva a foto anterior. Cabeçalho: nome centralizado, edição no canto superior direito e tags alinhadas abaixo da foto.

Ajuste posterior: enquadramento usa somente arraste e zoom, sem barras horizontal/vertical. Edição no canto superior direito do painel branco, fora do cabeçalho verde.
