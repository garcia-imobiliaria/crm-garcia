# Cadastro completo de contatos

## Formulário

- Foto, pessoa (física ou jurídica), nome completo ou razão social, e-mail, sexo (pessoa física), CPF e RG ou CNPJ.
- Até 10 telefones, cada um com país (bandeira e DDI) e máscara brasileira. O primeiro é o telefone principal, usado nas listas. Números adicionais também são únicos entre contatos. Países e códigos vêm de `libphonenumber-js`; bandeiras SVG de `country-flag-icons`, servidas pelo painel em `/flags/XX.svg`, sem emoji nem CDN. Prefixos compartilhados (como +1) são inferidos pelo número ao reabrir; números incompletos podem não distinguir países que compartilham o DDI.
- Endereço compartilhado entre contatos e imóveis: consulta automática por CEP (ViaCEP) e sugestões do Google durante a digitação, escolhidas por clique ou Enter. A sugestão só preenche os campos depois de escolhida, e todos continuam editáveis. As sugestões usam a Places API (New) pelo servidor, com sessão por busca e limite de 60 buscas por minuto por usuário. `GOOGLE_PLACES_API_KEY` é opcional; sem ela, usa `GOOGLE_GEOCODING_API_KEY`.
- Conta bancária e Pix em seções próprias. A lista pública de bancos da BrasilAPI fica em `apps/web/lib/bancos.json` para pesquisa local. Agência de cinco dígitos recebe hífen antes do último dígito; conta só com dígitos recebe hífen antes do dígito final, preservando zeros. Nenhum dígito é calculado. A chave Pix é conferida conforme o tipo escolhido.
- Documentos: ver [DOCUMENTOS_CONTATOS.md](DOCUMENTOS_CONTATOS.md).
- Alertas aparecem em vermelho no topo, com os campos identificados marcados.

O editor compacto, aberto dentro do cadastro de imóvel, mostra só pessoa, nome, e-mail e o telefone principal; ele não altera os telefones adicionais.

## Foto

A foto é escolhida num quadro 3:4; um diálogo permite arrastar e aplicar zoom para enquadrar o rosto. A confirmação gera um JPEG 600×800 (até 2 MB), enviado só ao salvar o contato; cancelar mantém a foto anterior. A foto fica em `contato_fotos` e é lida com a mesma verificação de acesso do contato.

## Papéis

Papéis não são gravados pelo formulário. Proprietário, captador, corretor e os vínculos com imóveis (inquilino, fiador, interessado, comprador) são derivados dos cadastros. O papel "lead" já gravado continua reconhecido; a entrada automática de leads (OLX, site) será conectada no módulo de leads.

## Vínculos pessoais e empresas

Ficam numa tabela única entre os dois contatos (`contato_relacoes`), aparecem nas duas fichas e são removidos dos dois lados. O texto explicita a direção ("Este contato é pai de Ana", "Ana é mãe deste contato"). Inclusão e remoção são imediatas e entram no histórico dos dois contatos.

## Privacidade

- Contatos são compartilhados ou privados. No formulário completo, o padrão é compartilhado; criados por outras vias (API sem o campo, importações) são privados.
- Administrador, gerente e o criador sempre acessam. Compartilhados ficam acessíveis aos corretores, salvo os bloqueados; privados, só aos corretores liberados. Marketing e financeiro não acessam o módulo.
- A mesma regra vale para documentos, foto, vínculos, as opções de contatos no cadastro de imóveis e os nomes de proprietários e responsáveis na ficha do imóvel.
- Só a gestão e o criador alteram privacidade, acessos e dados bancários; os dados bancários e as listas de acesso não são enviados aos outros corretores que veem o contato.
- A migração manteve os contatos existentes privados e liberou cada um aos corretores que já o alcançavam pelos próprios imóveis.

## Lista e ficha

A lista mostra os cartões em duas colunas (PF/PJ, nome, telefone ou e-mail, foto quando houver) e abre a ficha escolhida ao lado, sem sair da página; respostas antigas são descartadas ao trocar de contato rapidamente. **Editar contato** abre a página do contato em modo de edição. A ficha mostra, em sequência, informações, documentos, imóveis vinculados, vínculos pessoais e o histórico (com as datas de cadastro e atualização).
