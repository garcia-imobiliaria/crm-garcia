# Glossary

The fixed domain vocabulary of the CRM. Use these terms, exactly as they appear in code, in identifiers, UI text, tests and docs; do not invent synonyms. When a new concept appears, add a row here in the same change. The English name is only for test file names, contract schema names and English prose.

Short paths in the `Where` column: `schema/` is `packages/database/src/schema/`, `contracts/` is `packages/shared/src/contracts/`, `domain/` is `packages/domain/src/`, `components/` is `apps/web/app/components/`. A bare name is a table; `/api/...` and `/publico/...` are API routes; other `/...` paths are panel or site pages.

## Listings (Imóveis)

| Term (code) | English name (tests/docs) | Meaning | Where |
| --- | --- | --- | --- |
| `imovel` / `imoveis` | property (`propertyRecord`, `properties.test.ts`); listing (`listing.spec.ts`) | A real-estate unit the agency catalogs. | `imoveis`, `contracts/properties.ts`, `domain/imoveis/` |
| `codigo_referencia` | reference code | Human-readable property code (e.g. `IMV-0001`). | `imoveis.codigo_referencia` |
| `tipo_imovel` | property type | Kind of property (apartamento, casa, ...); free text in the database. | `imoveis.tipo_imovel`, `PROPERTY_TYPES` |
| `finalidade` | purpose | Business modalities the property is offered for. | `imoveis.finalidade`, `PURPOSES` |
| `status` | property status | Availability of the property. | `imoveis.status`, `PROPERTY_STATUSES` |
| `situacao` | construction stage | Stage of the building (launch, under construction, ready). | `imoveis.situacao`, `PROPERTY_STAGES` |
| `ativo` | active | Flag kept equal to `status <> 'inativo'`; an inactive property is not closed. | `imoveis.ativo`, `domain/imoveis/alterarImovel.ts` |
| `no_site` (no site) | on the site | The property shows on the public site: `publicado_site`, not inactive, and `disponivel` or `reservado`. The same rule tags the cards, filters the catalogue and allows sharing. | `?no_site=true\|false`, `ELEGIVEL` in `domain/vitrine/repositorio.ts`, `apps/web/lib/publicacao.ts` |
| `valor_venda` / `valor_aluguel` / `valor_temporada` | sale / rent / daily value | Asking prices; `valor_temporada` is a per-day reference. | `imoveis` |
| `valor_condominio` / `valor_iptu` | condo fee / property tax | Recurring charges of the property. | `imoveis` |
| `area_util` / `area_total` / `area_terreno` | usable / total / lot area | Areas in m². | `imoveis` |
| `em_condominio` | in a condominium | `NULL` unknown, `TRUE` confirmed, `FALSE` not in one. | `imoveis.em_condominio` |
| `dados_complementares` | property details (`propertyDetailsSchema`) | JSONB of known extra fields; unknown keys are rejected. | `imoveis.dados_complementares`, `contracts/property-details.ts` |
| `uso` | use | Residential, commercial, mixed or rural use. | `dados_complementares.uso` |
| `proprietario` / `imovel_proprietarios` | owner (`propertyOwnerShare`) | Contact that owns a share (`percentual`) of a property. | `imovel_proprietarios` |
| `captador` (`captador_contato_id`) | capturer | Contact who brought the property to the agency. | `dados_complementares`, `domain/imoveis/contatosVinculados.ts` |
| `corretores` | brokers (contact ids) | Contacts acting as brokers on the property. | `dados_complementares.corretores` |
| `responsaveis` (`captador_id`, `corretor_id`) | — | Capturer and broker names on the property file; falls back to the legacy user ids. | `domain/imoveis/fichaCompleta.ts` |
| `visivel_corretores` | shared with brokers | Lets every `corretor` see the property. | `imoveis.visivel_corretores`, `domain/acesso/acessoImoveis.ts` |
| `exclusividade_captacao` / `exclusividade_venda` | exclusivity | Exclusive listing or sale agreement with the owner. | `imoveis` |
| `caracteristica` / `caracteristicas` | feature (`featureRecord`, `features.test.ts`) | Catalog item (room, amenity, infrastructure) selectable on a property. | `caracteristicas`, `imovel_caracteristicas` |
| `foto` / `imovel_fotos` | photo (`photos.spec.ts`) | Gallery image of a property, ordered by `ordem`. | `imovel_fotos`, `domain/imoveis/fotos.ts` |
| `is_capa` / `foto_capa` | cover photo | The one photo shown first; at most one per property. | `imovel_fotos.is_capa` |
| `galeria` | gallery (`galleryResponse`) | Ordered photos of a property, cover first. | `components/GaleriaImovel.tsx` |
| `midia` / `imovel_midias` | media | Video URL of a property, read by the OLX feed. | `imovel_midias`, `domain/portais/grupoOlx.ts` |
| `documento` / `imovel_documentos` | document (`documents.spec.ts`) | PDF attached to a property, with a `tipo`. | `imovel_documentos`, `domain/imoveis/documentos.ts` |
| `ficha` | property file (`propertyFile`) | Full view of one property (`/imovel/[id]`). Code only: in text people read it is "página do imóvel", because "ficha" alone is taken for the ficha cadastral. "Ficha cadastral" and "ficha da área" are always written in full on first mention. | `components/FichaImovel.tsx`, `domain/imoveis/fichaCompleta.ts` |
| `historico` / `imovel_historico` | change history | Columns changed on each property update. | `imovel_historico` |
| `qualidade` | listing quality (`listingQuality`) | Weighted checklist score of a property's data. | `domain/imoveis/qualidadeImovel.ts` |
| `qualidade_documental` | document quality | Share of the applicable document kinds attached to the property. | `contracts/property-file.ts`, `domain/imoveis/qualidadeImovel.ts` |
| `comparacoes` | market comparison (`marketComparison`) | Average price per m² in the city and neighbourhood. | `contracts/property-file.ts` |

## Contacts (Contatos)

| Term (code) | English name (tests/docs) | Meaning | Where |
| --- | --- | --- | --- |
| `contato` / `contatos` | contact (`contacts.spec.ts`) | A person or company the agency deals with. | `contatos`, `contracts/contacts.ts`, `domain/contatos/` |
| `tipo_pessoa` | person type | Natural (`fisica`) or legal (`juridica`) person. | `contatos.tipo_pessoa` |
| `papeis` | contact roles (`CONTACT_ROLES`) | Roles stored on the contact. | `contatos.papeis` |
| `interessado` | interested | Role derived from a property link, never stored on the contact. | `effectiveContactRoleSchema` |
| `lead` | lead | A contact who identified themselves (name and phone) as looking to buy or rent, or to advertise a property: through the site form, a portal or the team. A click on a contact button is not a lead (see `clique de contato`). | `contatos.papeis` |
| `lead novo` / `lead atendido` | new / handled lead | Whether someone at the agency has already answered the lead. The later stages (visit, closing) belong to the funnel. | not built yet |
| `lead de captação` | capture lead | A `lead` who wants to advertise a property with the agency. It does not create a property in the catalogue. | not built yet |
| `vinculo` / `contato_imoveis` | link (`contactLinkInput`) | Contact tied to a property with a `papel`. | `contato_imoveis`, `POST /api/contatos/:id/vinculos` |
| `relacao` / `contato_relacoes` | relation (`contactRelation`) | Personal or business link between two contacts. | `contato_relacoes` |
| `conjuge` / `contato_conjuges` | spouse (`contactSpouse`) | The single spouse of a contact. | `contato_conjuges`, `GET /api/contatos/:id/conjuges` |
| `qualificacao` | qualification (`contact-qualification.test.ts`) | Nationality, marital status, profession and ID issuer used in agreements. | `CONTACT_QUALIFICATION_FIELDS` |
| `contato_documentos` | contact document (`contact-documents.test.ts`) | ID, proof of address or income file of a contact. | `contato_documentos`, `domain/contatos/documentos.ts` |
| `sem_vinculo_desde` | retention start | Start of the deletion countdown for a document of a contact without links. | `contato_documentos`, `domain/contatos/retencaoDocumentosContatos.ts` |
| `contato_fotos` | contact photo (`contact-photo.test.ts`) | Profile picture of a contact. | `contato_fotos` |
| `contato_chaves` | identity keys | Normalized phone, e-mail, CPF, CNPJ and RG reserved to block duplicates. | `contato_chaves` |
| `conflitos` | conflicts | Identifiers a contact shares with another (legacy duplicates). | `contactListItem.conflitos` |
| `contato_historico` | contact history / note (`contactNoteInput`) | Changed fields and free-text notes on a contact. | `contato_historico` |
| `privado` / `acesso_usuarios` / `bloqueados` | private / access grants / blocks | A `privado` contact is seen only by its creator, management and granted users; blocked users never see it. | `contatos`, `domain/acesso/acessoContatos.ts`, `GET /api/contatos-acessos` |
| `dados_bancarios` | bank data (`contactBankData`) | Bank account, Pix key and preferred `repasse_metodo` of a contact. | `contatos.dados_bancarios`, `CONTACT_BANK_FIELDS` |

## Contracts and closings (Contratos, fechamentos, arquivo)

| Term (code) | English name (tests/docs) | Meaning | Where |
| --- | --- | --- | --- |
| `contrato` / `contratos` | agreement (`agreements.spec.ts`, `agreements.test.ts`) | Sale, rental or vacation-rental agreement; one active per property. | `contratos`, `contracts/agreements.ts`, `domain/contratos/` |
| `modalidade` (agreement) | agreement kind | Sale, long-term rental or vacation rental. | `AGREEMENT_KINDS` |
| `versao` / `contrato_versoes` | version | Immutable full snapshot written on each save that changes something; saving the same content again writes none. | `contrato_versoes` |
| `excluido_em` / `excluido_por` | deleted | Soft deletion of an agreement by management, freeing the property for a new one. | `contratos`, `DELETE /api/contratos/:id` |
| `externo` | external agreement | Agreement made outside the CRM, with its file attached. | `externalData` |
| `contrato_documentos` | agreement document (`agreementDocument`) | PDF or Word file attached to an agreement version, kept in storage. | `contrato_documentos`, `domain/contratos/documentosAnexados.ts` |
| `categoria` (agreement document) | document category | Independent document slot with its own attachment history: agreement, administration, check-in or check-out inspection. | `contrato_documentos.categoria`, `AGREEMENT_DOCUMENT_CATEGORIES` |
| `contrato_configuracao` / `padroes` | agreement settings / defaults | Defaults and guarantee clauses for new rental agreements, copied into each version. | `contrato_configuracao`, `/contratos/configuracao` |
| `garantia` | lease guarantee | Guarantee of a rental agreement. | `LEASE_GUARANTEES` |
| `locadores` / `locatarios` / `fiadores` / `testemunhas` | landlords / tenants / guarantors / witnesses | Parties (`agreementParty`) of an agreement. | `leaseData` |
| `tratamento` | treatment | Grammatical gender used to agree role names; never inferred from the name. | `agreementTreatmentSchema`, `domain/contratos/participantesContrato.ts` |
| `administracao` (`com_administracao`) | administration agreement (`administrationData`) | Property-management agreement captured with a rental version. | `domain/contratos/administracaoContrato.ts` |
| `repasse_metodo` | transfer method | How the owners' proceeds are paid out. | `ADMINISTRATION_PAYMENTS` |
| `gestao` (agreement) | agreement management (`agreementManagement`) | Operational metadata imported from the source system; not editable. | `contracts/agreements.ts` |
| `financeiro` (agreement) | agreement finance (`agreementFinance`) | Editable commission, payment and completion of a sale. | `contracts/agreements.ts` |
| `minuta` | draft | Word document generated from a model and a version. | `domain/contratos/minutaLocacao.ts`, `domain/contratos/minutaVenda.ts` |
| `modelo` | model | Original Word template (`fiador`, `seguro`, `venda`, `administracao`). | `packages/domain/modelos/contratos/`, `domain/contratos/modelosContrato.ts` |
| `modelo-base` | base model | Blank editable model of a kind, without contact or property data. | `GET /api/contratos/modelo-base`, `domain/contratos/modeloBaseContrato.ts` |
| `documento_base` | base document | A blank approved document staff download to hand out: a base model of a contract, an autorização de venda or a ficha cadastral de locação, in Word or PDF. | `GET /api/contratos/modelo-base`, `domain/cadastro/documentos.ts` |
| `autorizacao_venda` | sale authorization | Document in which the owner authorizes the agency to sell a property. | `packages/domain/modelos/cadastro/autorizacao-venda.docx` |
| `ficha_cadastral` (`ficha_locacao`) | registration form | Form with the personal data and documents of a person who rents a property; the same form serves tenant and guarantor, who mark their role. | `packages/domain/modelos/cadastro/ficha-locacao.docx` |
| `herdeiros` | heirs' sale | Sale model for a property sold by heirs (`SALE_FIELDS`). | `saleData` |
| `pendencias` | pending items | What still blocks generating the Word and PDF of the current version: missing data, or a wrong CPF or CNPJ. An external contract has none. | `agreementDetail` |
| `vistoria` | inspection (`inspection.ts`) | Room-by-room checklist of a property, generated blank and attached signed. | `GET /api/contratos/:id/vistoria/:formato`, `domain/contratos/vistoria.ts`, `packages/shared/src/inspection.ts` |
| `vistoria_mobilia` | inspection furniture (`inspectionFurnitureSchema`) | Furniture per room used by the inspection checklist. | `dados_complementares.vistoria_mobilia` |
| `imoveis_proprios` / `proprio` | owned property (`ownedPropertyRule`) | Property of the agency itself, chosen per owner; marked in the agreement list. | `imoveis_proprios_config`, `domain/contratos/imoveisProprios.ts`, `/administracao/imoveis-proprios` |
| `fechamento` | closing (`closing.spec.ts`, `closing.test.ts`) | Registers a sale or rental: an archive event plus status `vendido`/`alugado`. | `POST /api/imoveis/:id/fechamento`, `domain/arquivo/servico.ts` |
| `arquivo` / `arquivo_eventos` | archive / archive event (`archive.spec.ts`) | Immutable snapshot of a property at the time of a deal. | `arquivo_eventos`, `contracts/archive.ts`, `domain/arquivo/` |
| `origem` | archive origin | Who made the deal of an archive event. | `arquivo_eventos.origem` |
| `reabrir` (`reaberto_imovel_id`) | reopen | Brings an archived property back into the catalog. | `POST /api/arquivo/:id/reabrir` |
| `comissao` | commission | Commission earned on a deal. | `arquivo_eventos.comissao` |

## Requests and approval (Solicitações)

| Term (code) | English name (tests/docs) | Meaning | Where |
| --- | --- | --- | --- |
| `solicitacao` | request | A `corretor`'s change that needs management approval. On screen always "solicitação", never "pedido". | `/solicitacoes`, `contracts/requests.ts`, `domain/solicitacoes/` |
| `solicitacoes_edicao` | edit request (`edit-requests.spec.ts`) | Proposed property changes (`alteracoes`) against a `base` snapshot. | `solicitacoes_edicao` |
| `solicitacoes_exclusao` | deletion request (`deletion-requests.spec.ts`) | Request to delete a property, with an optional `motivo`. | `solicitacoes_exclusao` |
| `revisao` / `decisao` | review / decision | Approval or refusal by `administrador` or `gerente`. On screen "Aprovada" / "Recusada" (stored `aprovada` / `negada`). | `POST /api/solicitacoes-*/:id/revisao` |
| `motivo_recusa` | refusal reason | Why a request was refused: required, read by the requester, never changed later. Requests refused before it existed have none. | `solicitacoes_*.motivo_recusa` |
| `novas` (`visto_em`) | new decision | A decided request whose requester has not opened the list that shows it. | `GET /api/solicitacoes/contagens`, `POST /api/solicitacoes-*/vistas` |
| `solicitante` / `revisor` | requester / reviewer | Names of the user who asked and who decided. | `editRequestRecord` |

## Ficha cadastral (Cadastro)

| Term (code) | English name (tests/docs) | Meaning | Where |
| --- | --- | --- | --- |
| `link de ficha` (`cadastro_links`) | registration link (`registration.test.ts`) | A 7-day, revocable link a team member sends to a client (a tenant, or a guarantor tied to a tenant) to fill in the ficha cadastral; it can start from a contato, which the approved ficha completes. Its token is stored as a hash and encrypted (key derived from `JWT_SECRET`), so the team can copy an open link again. | `cadastro_links`, `contracts/registration.ts`, `domain/cadastro/` |
| `ficha cadastral` | registration form | The personal data and documents (identity, proof of address, income tax, marriage certificate) a client sends, with the spouse's when married or in a stable union. | `/cadastro/publico/[token]`, `/publico/cadastros/:token` |
| `envio` (`cadastro_envios`) | submission (`registrationSubmissionRecord`) | What a client filled in through a link: a `rascunho` until sent, then `pendente`, `aprovado` or `rejeitado`. | `cadastro_envios`, `/cadastro`, `/api/cadastro/envios` |
| `revisao` de um envio | submission review | Approving creates or updates the contact (and spouse) with its documents; rejecting closes it. Thirty days after the review (or after the link ended, for a draft) the retention job deletes the envio's files and clears its `dados`, keeping status, dates and reviewer. Same CPF or CNPJ as a contact is a duplicate that only `administrador` or `gerente` resolve, choosing the contact and the right value of each field that differs. | `POST /api/cadastro/envios/:id/revisao`, `domain/cadastro/revisao.ts` |

## Users and roles (Usuários e perfis)

| Term (code) | English name (tests/docs) | Meaning | Where |
| --- | --- | --- | --- |
| `usuario` / `usuarios` | user (`users.spec.ts`) | Staff account that logs in to the panel. | `usuarios`, `domain/usuarios/` |
| `perfil` | role (`buildUser(role)`) | Access profile of a user. | `PERFIS` in `contracts/enums.ts` |
| `administrador` | admin | Full access, including user creation. | `PERFIS` |
| `gerente` | manager | Management: approves requests, closes deals, deletes agreements. | `PERFIS` |
| `corretor` | broker; agent (`packages/testing`) | Sales staff; sees own and shared properties. | `PERFIS` |
| `marketing` | marketing | Manages property photos; sees properties without private data. | `PERFIS` |
| `financeiro` | finance | Finance staff role, on standby: no API route grants it access yet and the panel does not offer it for new accounts. | `PERFIS` |
| `gestao` | management | `administrador` and `gerente` together. | `domain/acesso/acessoImoveis.ts`, `/administracao` |
| `acesso` | visibility | Rules for which properties and contacts a user may see. | `domain/acesso/` |
| `permissao` (`exigirPerfil`, `ErroPermissao`) | permission | The `perfil`s allowed to run a domain operation; any other `perfil` is refused with 403 before the input is read. | `domain/acesso/perfis.ts` |
| `aceite` / `usuario_aceites` | acceptance | Record of accepted terms and privacy; login does not write one. | `usuario_aceites`, `domain/usuarios/configLogin.ts` |
| `convite` | invitation (`invitations.test.ts`) | Account created without a password (`senha_hash` null, "Convite pendente") plus a one-time e-mailed link, valid for 7 days, to create it. Cancelling deletes the account. | `POST /api/usuarios`, `/api/usuarios/:id/convite`, page `/convite` |
| `recuperacao` / `usuario_recuperacoes` | password reset (`password-reset.spec.ts`) | One-time e-mailed token to set a new password. | `usuario_recuperacoes`, `POST /api/esqueci-senha` |
| `versao_sessao` | session version | Bumped to invalidate existing sessions (`crm_sessao` cookie). | `usuarios.versao_sessao` |
| `limitarLogin` | login limit (`login-limit.test.ts`) | Throttle on failed logins. | `apps/api/src/middlewares/limitarLogin.ts` |

## Public showcase (Vitrine)

| Term (code) | English name (tests/docs) | Meaning | Where |
| --- | --- | --- | --- |
| `vitrine` / `site` | showcase (`showcaseProperty`, `site.spec.ts`) | Public website listing published properties. | `/site`, `GET /publico/imoveis`, `domain/vitrine/` |
| `publicado_site` | published on site | Property appears on the showcase. | `imoveis.publicado_site` |
| `destaque` | portal highlight | Property highlighted on the Grupo OLX portals; needs `publicar_portais`. It has no effect on the site (see `destaque no site`). | `imoveis.destaque` |
| `destaque no site` | featured on site | Property that management chose to show first on the home page of the site, at most 6. Independent of `destaque`. | not built yet |
| `mostrar_valor_site` | show price | Whether prices are shown on the showcase. | `imoveis.mostrar_valor_site` |
| `slug` / `titulo_site` / `meta_descricao_site` | slug / site title / meta description | SEO fields of a published property. | `imoveis` |
| `regiao` | region (`showcaseRegion`) | Coarse map cell (~1 km) shown instead of exact coordinates. | `domain/imoveis/regiaoPublica.ts` |
| `visualização` | view | One opening of a property's page on the site, reloads included. It counts openings, not people, and leaves out known robots. | `imovel_acessos_diarios`, `domain/acessos/` |
| `clique de contato` | contact click | A tap on a WhatsApp or phone link of the site, without personal data. On a property's page it counts for that property; elsewhere, only for the site. Never a `lead`: nobody identified themselves. | `imovel_acessos_diarios`, `site_acessos_diarios` |
| `taxa de contato` | contact rate | Contact clicks on the whole site per 100 views of property pages, over the same days. | `site_acessos_diarios` |

## Integrations (Integrações)

| Term (code) | English name (tests/docs) | Meaning | Where |
| --- | --- | --- | --- |
| `grupo-olx` / `grupoOlx` | OLX feed (`olx.spec.ts`, `olx.test.ts`) | VRSync XML feed of properties for the Grupo OLX portals. | `/integracoes/grupo-olx`, `domain/portais/grupoOlx.ts` |
| `publicar_portais` | publish to portals | Property is included in the portal feed. | `imoveis.publicar_portais` |
| `mapeamento` / `erros` / `avisos` | mapping / errors / warnings | Feature mapping and checks per property; `erros` block the export. | `contracts/olx.ts` |
| `imobzi_id` | Imobzi id | Id of the record in Imobzi, the previous CRM it was imported from. | `imoveis`, `contatos`, `apps/api/scripts/imobzi/` |
| `copia-local` (cópia local) | local copy | Hermano's database dump, restored on this machine. Staging gets it only anonymized; production gets it only as the carga da produção. | `apps/api/scripts/copia-local/`, `deploy/RUNBOOK.md` 2.1 |
| `carga da produção` | production load | The cópia local, prepared for production with its photos stored on the server, applied once over a new production database. Never applied over a database that already has properties or contacts. | `deploy/PRODUCAO.md` 2.7 |
| `armazenamento` | storage | Where uploaded files are kept. | `domain/armazenamento/` |
| `objeto` | stored object | A file kept in storage, named by its key. Not `arquivo`, which is the archive, nor `chave`, which is a contact's identity key. | `objetos`, `domain/armazenamento/` |
| `geocodificacao` | geocoding | Address to coordinates through Google Geocoding. | `POST /api/geocodificacao` |
| `enderecos/sugestoes` | address suggestions | Address autocomplete through Google. | `POST /api/enderecos/sugestoes`, `domain/enderecos/sugestoesEndereco.ts` |
| `email` | e-mail (SMTP; Mailpit in tests) | Outgoing mail, used for password reset. | `domain/comum/email.ts` |
| `conversaoPdf` | PDF conversion | Word and spreadsheet to PDF through local LibreOffice. | `domain/contratos/conversaoPdf.ts` |

## Operations (Operação)

| Term (code) | English name (tests/docs) | Meaning | Where |
| --- | --- | --- | --- |
| `implantacao` (implantação) / `implantar` | deploy | Putting a version of the system on a server. Not `publicar`, which is putting a property on the showcase or the portals. | `.github/workflows/deploy.yml`, `deploy/PRODUCAO.md` |
| `reversao` (reversão) | rollback | An implantação of an earlier version; data and migrations stay as they are. | `deploy/PRODUCAO.md` 4 |
| `novidades` | release notes (`novidades.spec.ts`) | What users notice in each version of the panel and the site, in pt-BR, grouped by área (Painel, Site), from `NOVIDADES.md`; shown on `/novidades` and in a one-time notice after an implantação. | `NOVIDADES.md`, `/novidades`, `components/AvisoNovidades.tsx` |
| `aparência` (`Aparencia`) | appearance (`tema.spec.ts`) | How the panel looks in one browser: its `tema` and `densidade`; not saved to the user's account. | `components/MenuAparencia.tsx` |
| `tema` | theme (`tema.test.ts`) | The panel's colours: Sistema, Claro or Escuro. | `apps/web/lib/tema.ts`, `apps/web/app/tema.css` |
| `densidade` | density (`densidade.test.ts`) | How tightly the panel spaces lists, tables, cards and page margins: Confortável or Compacta. | `apps/web/lib/densidade.ts`, `apps/web/app/globals.css` |

## Status values

Values are exact, as in the Drizzle schema (`check`) or the shared contracts. Sets marked "not checked" are enforced only by the API (or not at all).

- **`usuarios.perfil`** (`PERFIS`): `administrador`, `gerente`, `corretor`, `marketing`, `financeiro`.
- **`imoveis.status`** (`PROPERTY_STATUSES`): `disponivel`, `reservado`, `alugado`, `vendido`, `inativo`.
- **`imoveis.situacao`** (`PROPERTY_STAGES`): `lancamento`, `em_construcao`, `pronto`.
- **`imoveis.finalidade`** (`PURPOSES`): `venda`, `aluguel`, `venda_aluguel`, `temporada`, `venda_temporada`, `aluguel_temporada`, `venda_aluguel_temporada`.
- **`imoveis.tipo_imovel`** (`PROPERTY_TYPES`, not checked; the form offers more, see inconsistency 31): `apartamento`, `casa`, `terreno`, `sala_comercial`, `galpao`, `rural`.
- **`dados_complementares.uso`** (contract only): `residencial`, `comercial`, `residencial_comercial`, `rural`.
- **`dados_complementares.orientacao_solar`** (contract only): `norte`, `sul`, `leste`, `oeste`, `nordeste`, `noroeste`, `sudeste`, `sudoeste`.
- **`dados_complementares.chave_local`** (contract only): `caseiro`, `portaria`, `vizinho`, `imobiliaria`, `proprietario`, `outros`.
- **`caracteristicas.categoria`** (`featureCategorySchema`): `imovel`, `condominio`, `gerais`.
- **`imovel_midias.tipo`** (not checked; default `video`, the only value the code reads): `video`.
- **`imovel_documentos.tipo`** (`DOCUMENT_KINDS`): `termo_venda`, `termo_locacao`, `overlay`, `ficha_cadastral`, `contrato`, `inteiro_teor`, `outros`.
- **`contatos.tipo_pessoa`** (`personTypeSchema`): `fisica`, `juridica`.
- **`contatos.sexo`** (`CONTACT_SEXES`): `masculino`, `feminino`, `outro`, `nao_informado`.
- **`contatos.papeis`** (`CONTACT_ROLES`, not checked): `lead`, `proprietario`, `inquilino`, `fiador`, `comprador`, `corretor`, `captador`, `outro`; the API adds the derived `interessado`.
- **`contato_imoveis.papel`** (`linkRoleSchema`): `inquilino`, `fiador`, `interessado`, `comprador`.
- **Contact role on a property** (`propertyContactRoleSchema`, contract only): `proprietario`, `captador`, `corretor`, `inquilino`, `fiador`, `interessado`, `comprador`.
- **`contato_relacoes.tipo`** (`CONTACT_RELATION_TYPES`, not checked): `irmao`, `irma`, `pai`, `mae`, `filho`, `filha`, `avo`, `avo_feminina`, `neto`, `neta`, `conjuge`, `namoro`, `empresa`, `socio`, `outro`.
- **`contato_documentos.tipo`** (`CONTACT_DOCUMENT_KINDS`): `identidade`, `residencia`, `renda`, `outros`.
- **`solicitacoes_edicao.status`, `solicitacoes_exclusao.status`** (`requestStatusSchema`): `pendente`, `aprovada`, `negada`.
- **Review `decisao`** (`reviewInput`): `aprovar`, `negar`.
- **`arquivo_eventos.origem`** (`archiveOriginSchema`): `imobiliaria`, `concorrente`, `externo`.
- **Closing `modalidade`** (`closingInput`): `venda`, `aluguel`.
- **Agreement `modalidade`** (`AGREEMENT_KINDS`, in JSONB, not checked): `venda`, `locacao`, `temporada`.
- **Agreement `garantia`** (`LEASE_GUARANTEES`, not checked): `fiador`, `seguro`, `caucao`.
- **Agreement `pagamento`** (`LEASE_PAYMENTS`, not checked): `dinheiro`, `pix`, `cheque`, `boleto`, `transferencia`.
- **Agreement `repasse_metodo`** (`ADMINISTRATION_PAYMENTS`, not checked): `transferencia`, `pix`, `dinheiro`, `cheque`, `boleto`.
- **Agreement `indice_reajuste`** (`LEASE_INDEXES`, not checked): `Todos`, `IGP-M`, `IPCA`, `INPC`, `IGP-DI`; `Todos` (the settings default) keeps the model's text: any index, or free negotiation at the market price, as landlord and tenant agree. `Sem reajuste` survives only in agreements saved before 2026-12-24.
- **Agreement party `tratamento`** (`agreementTreatmentSchema`, not checked): `masculino`, `feminino`, `""`.
- **`contrato_documentos.categoria`** (`AGREEMENT_DOCUMENT_CATEGORIES`): `contrato`, `administracao`, `vistoria_entrada`, `vistoria_saida`.
- **`contrato_documentos.mime`** (`AGREEMENT_DOCUMENT_TYPES`): `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`.
- **OLX `transacao`** (contract only): `Sale/Rent`, `For Sale`, `For Rent`.

## Inconsistencies found

Places where one concept has two names (or one name has two concepts). Not fixed; for a human to decide.

1. **English name of `imovel`**: "property" in the contracts and tests (`packages/shared/src/contracts/properties.ts`, `apps/api/test/stack/properties.test.ts`, `packages/testing/src/builders/property.ts`) versus "listing" (`e2e/specs/listing.spec.ts`, `apps/api/test/stack/seeded-listing.test.ts`, `packages/shared/src/contracts/olx.ts:13`, `listingQuality` in `packages/shared/src/contracts/property-file.ts:9`). The e2e suite has both `imoveis.spec.ts` and `listing.spec.ts`.
2. **Language of e2e spec file names**: `e2e/specs/acessibilidade.spec.ts`, `autenticacao.spec.ts`, `imoveis.spec.ts` and `permissoes.spec.ts` are pt-BR; the other spec files are English.
3. **English name of `corretor`**: "broker" (`apps/web/app/(painel)/solicitacoes/page.tsx:8`, `apps/web/app/components/VinculosContatos.tsx:76`, `apps/web/lib/tipos.ts:42`) versus "agent" (`apps/api/test/stack/seeded-listing.test.ts:90`, `packages/testing/src/seed.ts:237`, `packages/testing/src/cli/seed-dev.ts:54`).
4. **`corretor` is a user role and a contact role**: `PERFIS` (`packages/shared/src/contracts/enums.ts:4`) and `CONTACT_ROLES` (`enums.ts:78`). In `dados_complementares`, `corretores` holds contact ids but `corretor_id` holds a user id (`packages/shared/src/contracts/property-details.ts:26,29`).
5. **Capturer and broker stored twice**: `captador_id`/`corretor_id` (user ids) and `captador_contato_id`/`corretores` (contact ids) in `packages/shared/src/contracts/property-details.ts:26-29` and `packages/domain/src/comum/tipos.ts:31-34`; `packages/domain/src/imoveis/alterarImovel.ts:96-97` drops the user-id pair when the contact pair is written.
6. **"Role" means two things in English**: `perfil` (`buildUser(role: Perfil)`, `packages/testing/src/builders/user.ts:15`) and `papel`/`papeis` (`CONTACT_ROLES`, `packages/shared/src/contracts/enums.ts:72`).
7. **Rental is `aluguel` and `locacao`**: property `finalidade` and closing `modalidade` use `aluguel` (`packages/shared/src/contracts/enums.ts:47`, `packages/shared/src/contracts/closing.ts:7`); agreement `modalidade` uses `locacao` (`packages/shared/src/contracts/agreements.ts:13`), as does `imovel_documentos.tipo` `termo_locacao` (`packages/database/src/schema/imoveis.ts:252`).
8. **Sale/rent axis is `finalidade` on a property and `modalidade` on closings and agreements** (`packages/shared/src/contracts/properties.ts:20`, `closing.ts:7`, `agreements.ts:13`).
9. **Sale agreements reuse rental party names**: sellers are `locadores` and buyers `locatarios` (`packages/shared/src/contracts/agreements.ts:218,225-226`, `packages/domain/src/contratos/minutaVenda.ts:14`).
10. **Feature table named `features` in comments**: `packages/shared/src/contracts/catalog.ts:5` and `properties.ts:87` say `features`; the tables are `caracteristicas` and `imovel_caracteristicas` (`packages/database/src/schema/caracteristicas.ts:5`, `imoveis.ts:258`).
11. **Archive table named `archive_events` in a comment**: `packages/shared/src/contracts/archive.ts:31`; the table is `arquivo_eventos` (`packages/database/src/schema/arquivo.ts:18`).
12. **`arquivo` means archive and file**: archive in `/arquivo`, `arquivo_eventos` and `packages/domain/src/arquivo/`; uploaded files are `objeto`s (`objetos`, `GET /api/fotos/:id`).
13. **`contrato` is three things**: an agreement, a property document kind (`packages/shared/src/contracts/enums.ts:118`) and an agreement document category (`contrato_documentos.categoria`).
14. **`midia` means photos and videos**: the panel page `/imovel/[id]/midia` manages photos (`apps/web/app/(painel)/imovel/[id]/midia/page.tsx:10`) and `/site/midia/[nome]` serves photos from `GET /publico/fotos/:nome` (`apps/api/src/app.ts:34`), while the table `imovel_midias` holds videos (`packages/database/src/schema/imoveis.ts:162-168`).
15. **Spouse kept in three places**: `contatos.conjuge_nome` (`packages/database/src/schema/contatos.ts:38`, `packages/shared/src/contracts/contacts.ts:91`), `contato_conjuges` fed by `contato_relacoes.tipo = 'conjuge'` (`packages/database/src/schema/contatos.ts:208`), and `dados_complementares.conjuge_nome` on the property (`packages/shared/src/contracts/property-details.ts:53`).
16. **Exclusivity has three fields**: `imoveis.exclusividade` (`packages/database/src/schema/imoveis.ts:71`), `exclusividade_captacao`/`exclusividade_venda` (`imoveis.ts:96-97`), and `dados_complementares.contrato_exclusividade` (`packages/shared/src/contracts/property-details.ts:50`).
17. **Sign on the property**: column `tem_placa` (`packages/database/src/schema/imoveis.ts:72`) versus `dados_complementares.permite_placa` (`packages/shared/src/contracts/property-details.ts:51`).
18. **Showing prices**: column `mostrar_valor_site` (`packages/database/src/schema/imoveis.ts:89`) versus `dados_complementares.exibir_valor_venda`/`exibir_valor_aluguel` (`packages/shared/src/contracts/property-details.ts:48-49`).
19. **Lot dimensions**: columns `medida_frente`, `medida_fundo`, `medida_direita`, `medida_esquerda`, `medida_raio`, `unidade_medida_terreno` (`packages/database/src/schema/imoveis.ts:80-85`) versus free-text `dados_complementares.dimensoes_terreno` (`packages/shared/src/contracts/property-details.ts:52`).
20. **Inactive property**: status `inativo` (`packages/shared/src/contracts/enums.ts:29`) and boolean `ativo` (`packages/database/src/schema/imoveis.ts:69`), both checked in `packages/domain/src/arquivo/servico.ts:132,203` and `packages/domain/src/imoveis/filtrosImoveis.ts:53`.
21. **`reservado` is shown as "Em negociação"** (`apps/web/app/components/FichaImovel.tsx:32`, `apps/web/app/components/ImovelForm.tsx:583`, `apps/web/app/components/ResumoCard.tsx:7`), and the list filter maps `negociacao` to it (`packages/domain/src/imoveis/filtrosImoveis.ts:79,91`).
22. **Review decision verbs versus stored status**: `aprovar`/`negar` (`packages/shared/src/contracts/requests.ts:44`) are stored as `aprovada`/`negada` (`packages/shared/src/contracts/enums.ts:107`).
23. **Pagination fields**: English `page` beside `total_paginas` (`packages/shared/src/contracts/envelope.ts:26-27`, `packages/shared/src/contracts/responses.ts:34,37`); the showcase uses `page` and `paginas` (`packages/shared/src/contracts/public.ts:109-110`).
24. **Model file names differ from their values**: the `seguro` guarantee uses `loft.json`, and the sale model is `venda` (`venda.docx`) but its paragraphs are `herdeiros.json` (`packages/domain/src/contratos/modelosContrato.ts:7-8,17,29`).
25. **English name of `contrato`**: "agreement" in the contracts and tests (`packages/shared/src/contracts/agreements.ts:6-7`, `e2e/specs/agreements.spec.ts`) versus "contract" in `e2e/specs/contracts-panel.spec.ts` and the panel docs (`apps/web/app/(painel)/contratos/page.tsx:28`, `apps/web/app/(painel)/contratos/novo/page.tsx:12`, `apps/web/app/components/ConfiguracaoContrato.tsx:31`).
26. **`gestao` means management and imported agreement metadata**: `administrador` plus `gerente` (`packages/domain/src/acesso/acessoImoveis.ts:15`) versus the agreement field `gestao` (`agreementManagement`, `packages/shared/src/contracts/agreements.ts:115,151`).
27. **`financeiro` is a user role and an agreement field**: `PERFIS` (`packages/shared/src/contracts/enums.ts:4`) versus `financeiro: agreementFinance` (`packages/shared/src/contracts/agreements.ts:142,149`).
28. **`administracao` means the administration agreement and the management area**: `com_administracao`/`administracao` and the file category `administracao` (`packages/shared/src/contracts/agreements.ts:152-154`, `packages/database/src/schema/contratos.ts:114`) versus the panel hub `/administracao`, whose component is named `Gestao` (`apps/web/app/(painel)/administracao/page.tsx:12`; `apps/web/app/(painel)/solicitacoes/page.tsx:12` reuses the name). Owned properties are `/administracao/imoveis-proprios` in the panel but `/api/contratos/proprios` in the API (`apps/api/src/routes/imovelRoutes.ts:113-114`).
29. **`vistoria` called a "visit"**: `packages/shared/src/inspection.ts:1` says "visit form", while `visita` means a showing (`visita_acompanhada`, `horarios_visita` in `packages/shared/src/contracts/property-details.ts:47,54`).
30. **Property privacy**: `imoveis.privado` (`packages/database/src/schema/imoveis.ts:73`, `packages/shared/src/contracts/properties.ts:56`) is not read by any access rule; property visibility is `visivel_corretores` (`imoveis.ts:93`, `packages/domain/src/acesso/acessoImoveis.ts`), while for contacts `privado` is the visibility flag (`packages/database/src/schema/contatos.ts:50`).
31. **Property types differ by place**: `PROPERTY_TYPES` says "offered by the form" but only tests and the seed use it (`packages/shared/src/contracts/enums.ts:58-66`); the form offers `Casa de Condomínio`, `flat`, `kitnet` and `loja` too (`apps/web/app/components/ImovelForm.tsx:417-432`), and the showcase fallback adds `cobertura` and `flat` (`apps/web/app/site/page.tsx:108-116`).
