# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions stay below 1.0.0 while the system is unfinished; how to release: [docs/plan/decisions/releases.md](docs/plan/decisions/releases.md).

## [Unreleased]

### Added

- On phones, the home and property pages of the site keep a contact bar in view, with WhatsApp and the phone (#281).
- The Grupo OLX feed answers on the site's domain (`/integracoes/grupo-olx.xml?token=`), still off until `OLX_FEED_TOKEN` is set, and lists the CRM's own photos as public JPEGs of up to 7 MB (`/site/fotos/:id.jpg`, `SITE_URL`). The photos of a property marked for Grupo OLX are public even when it is not on the site.

### Changed

- The site's photos come in the size of the screen, as WebP (`/site/fotos/:id?w=`), and the browser keeps them for a day. A property that leaves the site stops having its photos served at once (#281).
- A property with something to fix no longer blocks the Grupo OLX file: it stays out and the others go. With none ready there is still no file.
- The Grupo OLX page shows whether the feed is on, when the portal last read it (`portal_leituras`), which properties go and which stay out, with the reason.

### Fixed

- "Exibir preço de venda" and "Exibir preço de locação" show what the site does: on, unless someone hid the price. Showing a price also works on a property that hid them all (`mostrar_valor_site`) (#281).
- A property registered in the CRM no longer has its prices hidden on the site: the form sent `mostrar_valor_site: false` without anyone choosing it (#281).

- A photo title typed while the gallery refreshes is no longer replaced by the previous one, and going back to the earlier title right after saving another is saved too (#291).

## [0.12.0] - 2026-12-29

### Added

- The corretor learns what was decided: the number on "Minhas solicitações" counts the new decisions, and the lists mark them and show who decided, when and why. Opening a list clears its number (#255).

### Changed

- Refusing an edit or deletion request needs a reason, which the corretor reads (`motivo` in the review, 400 without it). If the property changed after the request, a reason is suggested (#255).
- Edit and deletion requests look and read the same: "solicitação", tabs, "Aprovada" and "Recusada", and a link to the property (#258, #262).
- The request screens show their title and an outline while they load, and so does "Editar cadastro" (#148).
- A property says when a request already waits: the corretor sees a notice instead of the deletion button, and before filling in the edit form (`pedidos_pendentes` in `GET /api/imoveis/:id`) (#256).
- Requesting the deletion of a property that has a contract is refused at once (409). The contract is named only to someone who may see it (#260).
- Opening a new or saved contract shows an outline of the form while it loads, and the save button says "Carregando o imóvel…" while a chosen property is being read (#267).
- Contract messages name the fields as the form does, and the pending items say only what is missing, for each person. A spouse's address is no longer asked for: the document uses the couple's (#269).
- The corretor sees what is still missing to generate the contract. Downloads stay with management, and the screens say so in one way. On a generated contract the attachment box is called "Contrato assinado" (#270).

### Fixed

- Requesting a deletion updates the menu number at once (#261).
- Deciding a deletion request disables the buttons, says what was decided and updates the menu number (#257).
- Deleting a property closes its waiting edit requests as refused, instead of leaving them with an approve button (#259).
- An external rental with a guarantee accepts a person typed by hand and registers them as a private contact, like a generated rental (#251).
- The payment date of a rental is never shown earlier than its first due date (#268).

## [0.11.0] - 2026-12-28

### Changed

- Saving a contract that is the same as the saved one opens it without writing another version.
- "This property already has a contract" names the contract and links to it in a new tab, when the person may see it; otherwise it only says to look for management.
- Leaving a new or edited contract, or the contract settings, with unsaved changes asks first.
- A file chosen while editing a generated rental is sent when the contract is saved, not only through "Anexar".
- Contracts refuse a new or changed CPF, CNPJ or phone that is not valid, on the field of each participant, spouse and witness (400 with `campos`). Empty is still accepted, and so is a wrong number the saved contract already had.
- A wrong CPF or CNPJ in the current version of a generated contract is a pending item: the Word and PDF wait for the correction. Earlier versions still open, and an external contract has no such item.
- "Editar mídia" shows its heading and an outline of the gallery while the photos load (#148).
- The rental list says how many contracts the month filter hides and shows them with one button (#264).

### Fixed

- A wrong CPF, CNPJ or phone from an old contract is no longer copied into the contact, nor does it stop the contract from being saved.
- Trying again after the connection drops, or a second tap, no longer answers "this property already has a contract" about the contract just saved. The form picks the id, and a repeated `POST /api/contratos` answers 200 with `repetido`; people the first attempt registered as contacts are recognised instead of registered again.
- When the contract is saved but its file is not sent, the form says so, stays open and the next attempt sends only the file.
- A tap made right after typing a photo's position is no longer lost: the new order is saved and the action happens (#243).
- An edit request lists every changed field on its own line, with the labels and values of the property form, instead of "[object Object]" and stored codes. Features, nearby places and inspection furniture show only what is added and removed (#254).
- Saving a contract returns to the list with it open, even outside the reference month, and says "Contrato salvo" (#264).
- Reopening a contract shows the saved marital status when it was stored in the feminine or as "união estável"; an old value outside the list is shown as written (#265).
- After a new version, the documents card still shows the file attached to the earlier one, and "Documentos anteriores" opens and downloads each file (#266).
- The inspection sheet ("Vistoria base") opens as a PDF in production: the API image now has LibreOffice Calc, not only Writer.

### Security

- The full content security policy is enforced on the panel and the site, joined with `frame-ancestors`; the report-only header is gone. A browser test fails on anything the policy blocks (#76).

## [0.10.0] - 2026-12-25

### Changed

- Deleting property photos, one or several, is confirmed in a dialog, wherever the gallery is scrolled (#233).
- Adding photos sends every file that can be sent and names each refused one with the reason. If the connection drops, it says which files are still missing (#235).
- Saving a contact refuses a CPF or CNPJ with wrong check digits, a Brazilian phone without a real area code (DDD) or with the wrong length, and a CEP without eight digits. Only what is new or changed is checked, so older contacts stay editable; foreign numbers and alphanumeric CNPJ are accepted (#228).
- A contact photo may be up to 25 MB when chosen; only the framed result, always under 2 MB, is uploaded (#229).

### Fixed

- Tapping "Definir capa", "Excluir", "Posição" or "Arrastar" right after typing a photo title does both: the title is saved and the action happens (#236).
- The messages of the photo gallery stay visible where the page is scrolled and are announced to screen readers (#233).
- A repeated phone, e-mail, CPF, CNPJ or RG names the existing contact and links to it in a new tab, when the person may see it; otherwise it only says to look for management (#227).
- On a phone, the contact's e-mail field takes the full width (#230).
- One refused document no longer drops the whole selection: the others are attached and each refused file is listed with its reason (#231).
- Saving a new property or contact twice, by a second tap or by trying again after the connection drops, no longer creates two nor refuses the second as a duplicate. The form picks the id, and a repeated `POST` answers 200 with `repetido` (#232).
- The public ficha cadastral checks CPF, CNPJ and phone like the contact does, so the client corrects them before sending instead of the approval being refused (#228).
- A contact whose old phone was stored with the 55 but without the `+` can be saved again.
- When the connection drops, forms say so in Portuguese instead of "Failed to fetch".
- Leaving a property or contact form with unsaved changes asks first: links, sign-out, the browser's back button, reload, close and the contact's Cancelar (#226).
- An invalid CEP or UF is marked on its own field before the property form is sent (#234).
- The panel no longer preloads its link to the public site, which failed on the other domain and filled the browser console with errors (#76).

## [0.9.0] - 2026-12-25

### Security

- Property photos are always stored without the data cameras and phones write in them (location, device, author). Until now only photos over 1.5 MB or 2560 px lost it.
- No other site can show the panel or the public site inside a frame, and the browser features the system does not use (camera, location, microphone, payment, USB) are off. A full Content-Security-Policy is sent in report-only mode: violations show in the browser console and block nothing yet (#76).

### Changed

- The property page shows an outline of itself (toolbar, photos, title and facts) while it loads, instead of "Carregando…" (#148).
- Contratos shows the heading and the buttons at once; only the list and the selected contract wait, behind an outline (#148).

### Fixed

- Opening a panel page by its address draws the loading outline beside the side menu, not under it.
- An average price per m² taken from one listing says "1 anúncio comparável" instead of "1 anúncios".

## [0.8.0] - 2026-12-24

### Changed

- "Filtros avançados" (Imóveis and Arquivo) opens as a side panel over the page, full screen on a phone, with the title, "Limpar filtros" and "Aplicar filtros" always visible. It opens with the map hidden too, and no longer shows a hidden map. Finalidade now applies with the other fields, on "Aplicar filtros" (#207, #211).
- "Todos" under "Índice de reajuste" now says what the contract will state: any index, or free negotiation at the market price (#93).
- The Financeiro role is no longer offered when creating or editing a user, unless the account already has it: there is nothing for it to see yet (#96).
- The public property page shows the sale and rent prices beside the title, above the photos ("Sob consulta" when hidden or missing). The link preview names the type, bedrooms, neighbourhood and city, without the price (#208).
- Imóveis tags the properties that are on the public site ("No site") and "Filtros avançados" filters by it. A property that is not on the site says why it cannot be sent and, to who cannot publish it, whom to ask (#210).
- A "Compartilhar" button near the title of a property that is on the site: on a phone it opens the phone's share menu, on a computer a menu with WhatsApp and "Copiar link". It replaces "Copiar link" in "Imóvel no site" (#209).

### Removed

- The "Sem reajuste" index, for new rental contracts and in Configuração padrão. Contracts saved with it open and download as before; saving a new version asks for another index (#93).

### Fixed

- The Bairro and Cidade filters (Imóveis and Arquivo) and the name search in Contatos ignore accents: "Manaira" finds Manaíra and "Jose" finds José (#206).
- Choosing Finalidade in the advanced filters no longer erases what was typed in the other fields (#207).
- "Limpar filtros" also clears what was typed and not applied yet.
- The panel's "×" closes it instead of putting the map in full screen (#211).
- With a keyboard or screen reader, the advanced filters take the focus, keep it, close with Escape and give it back to the button; the tags of the property cards are no longer Tab stops (#212).

## [0.7.0] - 2026-12-24

### Changed

- One "Aparência" button in the side menu replaces the three theme buttons: it chooses the tema (Sistema, Claro, Escuro) and the new densidade (Confortável or Compacta, which tightens lists, tables, cards and page margins), per browser. It also works with the menu folded to icons.
- Novidades reads like a document: one column, each version folds (the newest starts open), `/novidades#0.2.5` opens a version, and a Tudo · Painel · Site filter, kept in the address (`?area=site`), shows only one part. `NOVIDADES.md` groups each version under `### Painel` and `### Site` and accepts code, bold and internal links.

## [0.6.3] - 2026-12-24

### Added

- A notice under "Índice de reajuste", in the rental contract and in Configuração padrão, says when the generated document will not carry an index: "Todos" and "Sem reajuste" keep the template's adjustment clause (#93).

### Changed

- Contatos opens at once: the menu, the heading and the filters show while the contacts load, with an outline in the place of the cards and of the count. Filtering, searching and changing page no longer reload the whole page.

### Fixed

- Tapping a menu item while Imóveis (or Arquivo) is still loading opens the chosen page; on a slow connection the tap could be ignored.
- "Tentar novamente" on the error pages of the panel and of the public site asks the server for the page again; it used to show the same error until the page was reloaded.

## [0.6.2] - 2026-12-24

### Changed

- Property form, section "Divulgação e portais": the switches are grouped under Site, Grupo OLX, Equipe and Placa e exclusividade.

### Fixed

- A count of zero quartos, suítes, banheiros or vagas no longer shows on property cards and pages, in the panel and on the site. A blank count is saved as zero, so it is hidden too; a record with no value at all shows "—" in the panel and nothing on the site.
- The notices about channels match what is live: the pending one is the Grupo OLX feed only, and the property file says visits and contacts are not measured yet.
- Prices and areas in the property file no longer break in the middle of a value.
- The delete area of a property explains what deleting removes, instead of showing an empty divider.
- A company's contact page no longer lists empty CPF, RG, nationality, marital status, profession or sex, and a person's no longer lists an empty CNPJ; a value that is recorded always shows (#90).
- The contact page shows CPF and CNPJ punctuated; a stored value that is not a whole document is shown unchanged (#91).
- In the contact page's header the name sits beside the photo, with the role badges under it (#92).

### Security

- Next.js 16.5.3, which includes the security fixes of 16.5.2.

## [0.6.1] - 2026-12-23

### Fixed

- Opening Imóveis (or Arquivo) no longer blanks the page and loads the list twice on screen: an outline of the page shows until the data arrives, the cards stay while the map narrows the search to its area, and every map of the panel (Imóveis, Arquivo, Mapeamento and the property form) waits on the panel's background instead of a light grey one.

## [0.6.0] - 2026-12-23

### Added

- Invitations: "Novo usuário" asks for name, e-mail and perfil, and the person creates their own password from an e-mailed link (`/convite`), valid for 7 days and one use. Until then the account shows as "Convite pendente", cannot sign in and cannot be chosen as responsável. The administrator can send the invitation again or cancel it, which deletes the account nobody used.
- On a user's page, "Enviar link de nova senha" e-mails the usual 30-minute reset link; the current password works until the person creates another.

### Removed

- The initial password typed by the administrator, on the form and in `POST /api/usuarios`. The first administrator is still created with a password by `usuario:inicial`.

### Fixed

- An unknown address on the public site shows the site's own not-found page, with its header and footer, instead of the panel's.
- In the contract form, fields on the same row share label size, height and baseline ("Dia de pagamento", "Imóvel", "Início"), and the participant headings match the other labels.
- On the public site, "Tentar novamente" after a failed load is a button that reloads the page.

## [0.5.0] - 2026-12-23

### Added

- Links de ficha from a contact: its page creates a link that completes that contact (the client sees only the contact's name; administrador and gerente approve, and a CPF that differs or belongs to someone else blocks the approval) and a link for its guarantor, and lists both.
- Open links de ficha can be copied again, in Cadastro and on the contact's page. The token is stored encrypted, with a key derived from `JWT_SECRET`; links created before this version cannot be copied, but keep working.
- Performance traces in Sentry: one in ten page loads and requests of the panel and the site, from the browser to the call to the API. Addresses lose their query string, and the same cleanup as the error reports applies.
- In the public ficha, a complete CEP fills in the street, neighbourhood, city and state (ViaCEP, the same lookup as the panel); every field stays editable, and the client types the address when the lookup is unavailable. The CEP must have 8 digits and the state must be a valid two-letter code, in the form and in the API.

### Fixed

- Error reports no longer carry the token of a link de ficha or of a password reset, nor the label of the button clicked, which may hold a name.

## [0.4.0] - 2026-12-23

### Changed

- The side menu folds to icons with a button or Ctrl/⌘+B (names show on hover) and remembers the choice per browser. On phones it opens as a drawer from a slim top bar, so the page starts right below it. Menu entries have icons, and the brand and version are aligned. Built on shadcn/ui, the base for the next panel components.
- `release:prepare` refuses a version without a `NOVIDADES.md` line, and CI fails on any released version without one: a release with nothing visible still tells users something in plain words.

- In the public ficha, nationality is the same searchable list used in contacts and contracts, and follows the sex informed.
- The Cadastro list shows the expiry date only on links still open, not on revoked, expired or already sent ones.

### Fixed

- The public ficha checks fields as the person leaves them, not only when sending: e-mail, phone, CPF, and RG or CNH, which now takes only digits (5 to 14, with an optional final X). Occupation and nationality no longer accept digits. The API applies the same rules.
- "Criar link" in Cadastro no longer touches the guarantee field.
- A photo upload that fails says why: the server's message (for example, storage full), the status code when something in front of the CRM answers instead, a timeout or a dropped connection. It used to show only "Envio interrompido".
- Going back to Imóveis (the back link, the menu or the browser) keeps the list where it was: the pages already scrolled through come back fresh in one request and the list scrolls to the same place, also when the map frames the properties after loading. Changing a filter starts from the top.

## [0.3.1] - 2026-12-23

### Added

- Errors in the panel and the site, on the server and in the browser, are reported to Sentry when the production deploy sets `NEXT_PUBLIC_SENTRY_DSN` (`deploy/PRODUCAO.md` 7.1), tagged with the CRM version. Reports carry no user, cookies, headers, request bodies or query strings, and CPFs, CNPJs, phone numbers and e-mails in messages are replaced before sending. Vercel deployments (previews and staging) never report.

### Changed

- The API and the panel run on Bun 1.5.0 (was 1.4.4) in CI and production; staging on Vercel stays on 1.4 until Vercel offers 1.5.

## [0.3.0] - 2026-12-23

### Added

- Cadastro page: administrators, managers and brokers create revocable 7-day links (tenant, or guarantor tied to a tenant) that clients open without an account to fill in the ficha cadastral, attach documents and send it. The team reviews each envio: approving creates the contact (and spouse) with its documents; management resolves duplicate CPF or CNPJ contacts and conflicting values; brokers see only their own links and envios. Public routes are rate limited per IP and per link, check files by their content (10 MB) and a job deletes the files and clears the typed personal data of rejected and approved envios and of abandoned drafts (link expired or revoked) 30 days later, keeping status, dates and reviewer.
- The contacts search also matches CPF and CNPJ, with or without punctuation.
- The nationality of a contact and of a contract party is a searchable list of suggestions that also accepts any other text.
- Linking a spouse in the contact editor works like in the contracts: pick a registered person without a spouse, or register a new one by name and link them at once.
- The base-document download on the Contratos screen ("Download de documentos base") also serves the autorização de venda and the ficha de locação (tenant or guarantor), in Word or PDF, filtered by modality. `GET /contratos/modelo-base` takes `tipo=autorizacao_venda|ficha_locacao` and `formato=docx|pdf`.
- Dark theme for the panel and the sign-in pages, with a System / Light / Dark switch in the side menu; System follows the operating system and is the default. The choice is kept per browser (`tema` cookie). The public site stays light.
- Administrators manage the team on the new Usuários page (Administração → Usuários): see every account with its role and status, change a name or role, and deactivate or reactivate an account. A deactivated account is signed out at once and can no longer sign in; reactivating it does not revive old sessions. An administrator cannot deactivate or demote their own account. `GET /api/usuarios` and `PUT /api/usuarios/:id`.

### Changed

- New simplified Garcia logo in the panel (side menu, login, password recovery, channel icon) and in the header of the public site.
- The side menu shows the CRM version right below the brand, on phones too, without a background until hovered or focused, and no longer shows the "Ambiente local" label.
- The arrows of "Filtros avançados" (panel) and "A empresa" (site) are drawn instead of typed, turn up when open and are no longer read out by screen readers.
- The repository moved to `garcia-imobiliaria/crm-garcia` and is public; production images are published under `ghcr.io/garcia-imobiliaria/crm-garcia`.

### Fixed

- The contact editor no longer offers a company or someone who already has a spouse as a spouse, and a contact with a spouse shows who it is instead of failing on a second link. The API now refuses a spouse link that involves a company (400).

### Changed

- The local-copy scripts no longer treat the Cadastro branch tables as a special case; the new cadastro tables are anonymized like contacts.

## [0.2.5] - 2026-12-18

### Added

- The CRM version shows at the bottom of the side menu and opens the new Novidades page, with pt-BR release notes from `NOVIDADES.md`. After an update, each browser sees a one-time notice when the version has notes. `release:prepare` dates `NOVIDADES.md` and CI requires its section.

## [0.2.4] - 2026-12-18

### Fixed

- Screen readers announce the visible text of the logo link, the pickers (now "Imóvel: nome escolhido"), the area sheet button and the Word download buttons.

## [0.2.3] - 2026-12-17

### Fixed

- The 0.2.2 address changes take effect: the site only on garciaimoveis.com.br, its robots.txt and sitemap, and its own "page not found". Deploys now reload the web server's routing, which they kept from the first start.

## [0.2.2] - 2026-12-17

### Added

- The public site can be found on Google: it has a sitemap, canonical addresses and link previews for WhatsApp and social media.

### Fixed

- The site's buttons stay readable when the mouse is over them, and the "Quem somos" contact buttons are aligned.
- The "Conversar com a Garcia" button on an empty search opens WhatsApp in a new tab.
- The property page shows the area as "474,94 m²", like the cards.
- The site lives only on garciaimoveis.com.br: the copy under crm.garciaimoveis.com.br/site now redirects there, and unknown site addresses show the site's own "page not found" instead of the CRM login.

## [0.2.1] - 2026-12-17

### Fixed

- The map shows again on the public site and in the panel: production was built without the Google Maps key.

## [0.2.0] - 2026-12-17

### Added

- Production runs on the agency's own server: the panel at crm.garciaimoveis.com.br and the public site at garciaimoveis.com.br, with automatic HTTPS. Each merge into `main` is deployed after a backup, and an earlier version can be rolled back to.
- Nightly backups of the database, photos and documents, kept on the server and in the agency's Google Drive, with a tested restore.

### Changed

- On the cloud previews and staging, uploaded photos and documents are kept (Cloudflare R2) instead of being lost.
- Staging can hold the agency's real catalog from Hermano's copy, with every person (contacts, agreement parties, owners in mapped areas, users) replaced by stable fakes on this machine before anything reaches the cloud.
- Property and contact documents, contact photos and agreement documents are kept in storage instead of the database, byte for byte. Removing one, replacing a contact photo, deleting a property or the 45-day retention also removes the file.
- Photos larger than 2560 px or 1.5 MB are saved as JPEG of at most 2560 px, without metadata.
- Removing a photo from a gallery no longer removes it from the archive record of a closing: the archive keeps its own copy of the photos, which never changes.
- Photos are served from `/api/fotos/:id` (panel) and `/site/fotos/:id` (public site), and the browser keeps panel photos for a day. Uploads stop with a clear message when storage is full.

### Fixed

- The browser tab shows the Garcia logo instead of Vercel's, on the panel and on the site.
- A deploy to production no longer ends green without updating the server when the database is already running.
- After saving a contact, sections opened on its page no longer close by themselves, and a contact opened for editing from the list no longer goes back to the editor.

### Removed

- The manual Imobzi import workflow of 0.1.0, which never ran successfully: Imobzi's API no longer answers. The anonymized importer it fed is replaced by the local-copy scripts.

### Security

- Next.js 16.4.6, which fixes the moderate advisories of 16.4.1.

## [0.1.0] - 2026-11-24

First versioned release: everything built so far.

### Added

- Properties: listing, photos, features, documents, history, closings and archive, with edit and deletion requests.
- Contacts: qualification, spouse and relations, documents with retention, photo, privacy and links to properties.
- Contracts: rental, sale and administration agreements filled in Word, PDF through LibreOffice, vistoria checklists.
- Area mapping: drawing, KML import and export, Street View with a monthly cap, area files and area sales.
- Public showcase with catalog and map, and the OLX feed.
- Users with five profiles, password reset and login limits.
- Cloud preview per pull request into `dev` and staging from `dev`, on Vercel and Neon.
- Anonymized Imobzi import into staging, started by hand: properties stay real with photos and full address, people are replaced.
- `db:seed --no-photos` for environments that keep no files.
- Changelog, versions and GitHub Releases.

### Changed

- The database schema is in Drizzle with generated migrations. Databases created by the old SQL migrations are refused: create an empty one and run `db:migrate`.
- Business rules live in `@crm/domain`; the API only handles HTTP.
- Only the root `package.json` has a version.

### Fixed

- `SEED_BASE_URL` with a trailing slash no longer fails the seed's login.
- Reopening an archived property, and deleting a property that has contracts, no longer fail.
- Dependabot's pull requests no longer fail on the cloud preview.

### Removed

- The VM deployment (Compose, Caddy, systemd backups).

[0.12.0]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.12.0
[0.11.0]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.11.0
[0.10.0]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.10.0
[0.9.0]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.9.0
[0.8.0]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.8.0
[0.7.0]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.7.0
[0.6.3]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.6.3
[0.6.2]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.6.2
[0.6.1]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.6.1
[0.6.0]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.6.0
[0.5.0]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.5.0
[0.4.0]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.4.0
[0.3.1]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.3.1
[0.3.0]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.3.0
[0.2.5]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.2.5
[0.2.4]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.2.4
[0.2.3]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.2.3
[0.2.2]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.2.2
[0.2.1]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.2.1
[0.2.0]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.2.0
[0.1.0]: https://github.com/garcia-imobiliaria/crm-garcia/releases/tag/v0.1.0
