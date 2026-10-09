# Glossary: pt-BR → English

Authoritative names for the English conversion (T20–T24). Use these exactly. If a name you need is not here, derive it from the domain terms below; if that is still ambiguous, stop and ask. Brazilian document identifiers keep their names: `cpf`, `cnpj`, `rg`, `iptu` only inside compound names listed here, `imobzi_id`.

## Domain terms

| pt-BR                        | English                 | Notes                                                    |
| ---------------------------- | ----------------------- | -------------------------------------------------------- |
| imóvel / imóveis             | property / properties   |                                                          |
| contato                      | contact                 |                                                          |
| proprietário                 | owner                   |                                                          |
| corretor                     | agent                   | the role and the person                                  |
| captador                     | listing agent           | who brought the listing in                               |
| gerente                      | manager                 |                                                          |
| administrador                | admin                   |                                                          |
| financeiro                   | finance                 |                                                          |
| perfil (de usuário)          | role                    |                                                          |
| usuário                      | user                    |                                                          |
| Arquivo (módulo)             | archive                 | record of past deals and events                          |
| fechamento                   | closing                 | registering a sale or rental                             |
| reabertura / reabrir         | reopening / reopen      |                                                          |
| solicitação de edição        | edit request            |                                                          |
| solicitação de exclusão      | deletion request        |                                                          |
| revisão / revisar            | review                  |                                                          |
| característica               | feature                 |                                                          |
| foto / galeria / capa        | photo / gallery / cover |                                                          |
| mídia                        | media                   |                                                          |
| documento                    | document                |                                                          |
| vitrine / site público       | public site / showcase  | URL segment `site`; code module `showcase`               |
| ficha (do imóvel)            | details                 | the full property page/record                            |
| finalidade (venda/aluguel)   | purpose                 | business modality; not `uso`                             |
| uso (residencial/comercial)  | usage                   |                                                          |
| temporada                    | vacation rental         | value code `vacation`                                    |
| diária                       | daily rate              |                                                          |
| condomínio                   | condo                   |                                                          |
| IPTU                         | property tax            |                                                          |
| CEP                          | postal code             |                                                          |
| bairro / cidade / UF         | neighborhood / city / state |                                                      |
| logradouro / número / complemento | street / street number / address complement |                         |
| aceite (termos)              | terms acceptance        |                                                          |
| recuperação de senha         | password reset          |                                                          |
| sessão / versão da sessão    | session / session version |                                                        |
| histórico                    | history                 |                                                          |
| vínculo                      | link                    |                                                          |
| cônjuge                      | spouse                  |                                                          |
| Grupo OLX (integração)       | OLX                     | module `olx`                                             |
| geocodificação               | geocoding               |                                                          |
| qualidade (do anúncio)       | listing quality         |                                                          |
| região pública               | public region           |                                                          |
| filtros                      | filters                 |                                                          |
| opções de cadastro           | form options            |                                                          |

## Tables and columns

Columns not listed keep their name (`id`, `email`, `slug`, `latitude`, `longitude`, `url`, `status`, `cpf`, `cnpj`, `rg`, `imobzi_id`, `token_hash`, `checksum`).

| Table → new table                              | Columns (old → new)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------- | -------------------------------------------- |
| `usuarios` → `users`                           | nome→name, senha_hash→password_hash, perfil→role, ativo→active, criado_em→created_at, atualizado_em→updated_at, versao_sessao→session_version |
| `usuario_aceites` → `terms_acceptances`        | usuario_id→user_id, versao→version, termos_url→terms_url, privacidade_url→privacy_url, aceito_em→accepted_at |
| `usuario_recuperacoes` → `password_resets`     | usuario_id→user_id, expira_em→expires_at, usado_em→used_at, criado_em→created_at |
| `imoveis` → `properties`                       | codigo_referencia→reference_code, titulo→title, descricao→description, tipo_imovel→property_type, finalidade→purpose, cep→postal_code, logradouro→street, numero→street_number, complemento→address_complement, bairro→neighborhood, cidade→city, estado→state, valor_venda→sale_price, valor_aluguel→rent_price, valor_condominio→condo_fee, valor_iptu→property_tax, valor_temporada→daily_rate, area_util→usable_area, area_total→total_area, area_terreno→lot_area, quartos→bedrooms, suites→suites, banheiros→bathrooms, vagas_garagem→parking_spaces, mobiliado→furnished, aceita_pet→pets_allowed, ano_construcao→year_built, publicado_site→published_on_site, destaque→featured, criado_por→created_by, criado_em→created_at, atualizado_em→updated_at, ativo→active, situacao→construction_stage, exclusividade→exclusive, tem_placa→has_sign, privado→private, codigo_alternativo→alternative_code, quadra_bloco→block_lot, andares→floors, elevadores→elevators, nome_condominio→condo_name, medida_frente→front_measure, medida_fundo→back_measure, medida_direita→right_measure, medida_esquerda→left_measure, medida_raio→radius_measure, unidade_medida_terreno→lot_measure_unit, parcelas_iptu→property_tax_installments, titulo_site→site_title, meta_descricao_site→site_meta_description, mostrar_valor_site→show_price_on_site, link_anuncio_externo→external_listing_url, em_condominio→in_condo, visivel_corretores→visible_to_agents, numero_apartamento→unit_number, andar→floor, exclusividade_captacao→listing_exclusive, exclusividade_venda→sale_exclusive, publicar_portais→publish_to_portals, dados_complementares→details |
| `imovel_fotos` → `property_photos`             | imovel_id→property_id, ordem→sort_order, is_capa→is_cover, titulo→caption, criado_em→created_at |
| `imovel_midias` → `property_media`             | imovel_id→property_id, tipo→kind, ordem→sort_order, criado_em→created_at |
| `imovel_documentos` → `property_documents`     | imovel_id→property_id, tipo→kind, nome→file_name, conteudo→content, criado_por→created_by, criado_em→created_at |
| `imovel_caracteristicas` → `property_features` | imovel_id→property_id, caracteristica_codigo→feature_code |
| `imovel_proprietarios` → `property_owners`     | imovel_id→property_id, contato_id→contact_id, percentual→share_percent, criado_em→created_at |
| `imovel_historico` → `property_history`        | imovel_id→property_id, campos→fields, criado_em→created_at |
| `caracteristicas` → `features`                 | codigo→code, nome→name, categoria→category, grupo→feature_group, grupos_tipo→property_types, ordem→sort_order, ativo→active |
| `contatos` → `contacts`                        | nome→name, tipo_pessoa→person_type, telefone→phone, conjuge_nome→spouse_name, papeis→roles, criado_por→created_by, criado_em→created_at, atualizado_em→updated_at |
| `contato_chaves` → `contact_identifiers`       | tipo→kind, valor→value, contato_id→contact_id |
| `contato_historico` → `contact_history`        | contato_id→contact_id, campos→fields, texto→note, criado_por→created_by, criado_em→created_at |
| `contato_imoveis` → `contact_properties`       | contato_id→contact_id, imovel_id→property_id, papel→role |
| `arquivo_eventos` → `archive_events`           | imovel_id→property_id, dados→snapshot, data_evento→event_date, origem→origin, criado_por→created_by, criado_em→created_at, atualizado_em→updated_at, comissao→commission, reaberto_imovel_id→reopened_property_id, reaberto_em→reopened_at |
| `solicitacoes_edicao` → `edit_requests`        | imovel_id→property_id, titulo_imovel→property_title, solicitado_por→requested_by, alteracoes→changes, base→baseline, criado_em→created_at, revisado_por→reviewed_by, revisado_em→reviewed_at |
| `solicitacoes_exclusao` → `deletion_requests`  | imovel_id→property_id, codigo_referencia→property_reference_code, titulo_imovel→property_title, solicitado_por→requested_by, motivo→reason, revisado_por→reviewed_by, revisado_em→reviewed_at, criado_em→created_at |
| `schema_migrations` (name kept)                | arquivo→file_name, aplicado_em→applied_at (renamed by the migration runner, see T20) |

Database functions and triggers:

| Old                          | New                            |
| ---------------------------- | ------------------------------ |
| `fn_atualiza_timestamp`      | `set_updated_at`               |
| `registrar_alteracao_imovel` | `record_property_change`       |
| `contato_chave`              | `contact_identifier`           |
| `proteger_identidade_contato`| `protect_contact_identity`     |
| `historico_contato`          | `record_contact_change`        |
| `proteger_snapshot_arquivo`  | `protect_archive_snapshot`     |
| `trg_imoveis_atualizado_em`  | `properties_set_updated_at`    |
| `trg_contatos_atualizado_em` | `contacts_set_updated_at`      |
| `trg_usuarios_atualizado_em` | `users_set_updated_at`         |
| `imovel_historico_update`    | `properties_record_change`     |
| `contatos_identidade`        | `contacts_protect_identity`    |
| `contatos_historico`         | `contacts_record_change`       |
| `arquivo_imutavel`           | `archive_events_immutable`     |

## Enumerated values

| Column / key                         | Old → new |
| ------------------------------------ | --------- |
| `users.role`                         | administrador→admin, gerente→manager, corretor→agent, marketing→marketing, financeiro→finance |
| `properties.status`                  | disponivel→available, reservado→reserved, alugado→rented, vendido→sold, inativo→inactive |
| `properties.purpose`                 | venda→sale, aluguel→rent, temporada→vacation; combinations join in this order with `_`: sale_rent, sale_vacation, rent_vacation, sale_rent_vacation |
| `properties.property_type` (known)   | apartamento→apartment, casa→house, terreno→land, sala_comercial→commercial_room, galpao→warehouse, rural→rural. Other imported free-text values are data: leave them unchanged. |
| `properties.construction_stage`      | lancamento→off_plan, em_construcao→under_construction, pronto→ready |
| `contacts.person_type`               | fisica→individual, juridica→company |
| `contacts.roles`                     | lead→lead, proprietario→owner, inquilino→tenant, fiador→guarantor, comprador→buyer, corretor→agent, captador→listing_agent, outro→other |
| `contact_properties.role`            | inquilino→tenant, fiador→guarantor, interessado→prospect, comprador→buyer |
| `edit_requests.status`, `deletion_requests.status` | pendente→pending, aprovada→approved, negada→rejected |
| `archive_events.origin`              | imobiliaria→agency, concorrente→competitor, externo→external_agent |
| `property_documents.kind`            | termo_venda→sale_agreement, termo_locacao→lease_agreement, overlay→overlay, ficha_cadastral→registration_form, contrato→contract, inteiro_teor→registry_certificate, outros→other |
| `features.category`                  | imovel→property, condominio→condo, gerais→general |
| `features.feature_group`             | "Mobília e eletrodomésticos"→furniture_appliances, "Infraestrutura"→infrastructure, "Estruturas privativas"→private_structures, "Lazer compartilhado"→shared_leisure, "Ambientes"→rooms, "Segurança e serviços"→security_services |
| `details.usage`                      | residencial→residential, comercial→commercial, residencial_comercial→mixed_use, rural→rural |
| `details.sun_orientation`            | norte→north, sul→south, leste→east, oeste→west, nordeste→northeast, noroeste→northwest, sudeste→southeast, sudoeste→southwest |
| `details.key_location`               | caseiro→caretaker, portaria→front_desk, vizinho→neighbor, imobiliaria→agency, proprietario→owner, outros→other |

## `details` JSON keys (was `dados_complementares`)

uso→usage, proprietarios→owners, corretores→agent_ids, captador_contato_id→listing_contact_id, proprietario_id→owner_id, captador_id→listing_agent_id, corretor_id→agent_id, salas→living_rooms, cozinhas→kitchens, varandas→balconies, areas_servico→laundry_areas, dependencias→maid_quarters, area_construida→built_area, area_terreno→(removed in T18, column `lot_area` is the source), proximidades→nearby_places, orientacao_solar→sun_orientation, etapa→(removed in T18, column `construction_stage` is the source), alto_padrao→high_end, aceita_permuta→accepts_exchange, esquina→corner_lot, visita_acompanhada→accompanied_visit, exibir_valor_venda→show_sale_price, exibir_valor_aluguel→show_rent_price, contrato_exclusividade→exclusivity_contract, permite_placa→sign_allowed, dimensoes_terreno→lot_dimensions, conjuge_nome→spouse_name, horarios_visita→visit_hours, chave_local→key_location, chave_nome→key_holder_name, chave_telefone→key_holder_phone, observacoes_internas→internal_notes, taxas_extras→extra_fees. Inside `owners[]`: id→contact_id, percentual→share_percent.

The JSON snapshots in `archive_events.snapshot`, `edit_requests.changes` and `edit_requests.baseline` use property column names as keys: rename them with the column map above.

## Feature codes

cozinha→kitchen, suite_master→master_suite, lavabo→powder_room, area_servico→laundry_area, escritorio→home_office, sala_estar→living_room, sala_tv→tv_room, cozinha_integrada→open_kitchen, area_servico_isolada→separate_laundry_area, dependencia→maid_quarters, varanda→balcony, varanda_gourmet→gourmet_balcony, churrasqueira_privativa→private_barbecue, piscina_privativa→private_pool, quadra_futebol_privativa→private_soccer_court, quadra_poliesportiva_privativa→private_sports_court, sauna_privativa→private_sauna, jardim_privativo→private_garden, churrasqueira_condominio→shared_barbecue, piscina_condominio→shared_pool, quadra_futebol_condominio→shared_soccer_court, quadra_poliesportiva_condominio→shared_sports_court, sauna_condominio→shared_sauna, salao_festas_condominio→party_room, academia_condominio→shared_gym, playground_condominio→playground, studio_beleza→beauty_studio, spa→spa, cinema→cinema, portaria_24h_condominio→doorman_24h, vigilancia_condominio→shared_security, recepcao→reception, auditorio→auditorium, energia_solar→solar_power, agua_individualizada→individual_water_meter, acesso_sem_escadas→step_free_access, quarto→bedroom, closet→walk_in_closet, quintal→backyard, sala_tv_integrada→open_tv_room, sotao→attic, deposito→storage_room, sofa→sofa, cama_solteiro→single_bed, cama_casal→double_bed, cortina→curtains, armario_quarto→bedroom_wardrobe, armario_cozinha→kitchen_cabinets, rack_tv→tv_stand, tv→tv, mesa→table, cadeira→chairs, fogao→stove, geladeira→refrigerator, maquina_lavar→washing_machine, microondas→microwave, liquidificador→blender, airfryer→air_fryer, sanduicheira→sandwich_maker, fechadura_eletronica→smart_lock, cooktop→cooktop, academia_privativa→private_gym, cameras_privativas→private_cameras, area_gourmet→gourmet_area, bicicletario→bike_storage, brinquedoteca→kids_playroom, espaco_pet→pet_area, mercadinho→convenience_store, jardim_inverno→winter_garden, quadra_tenis→tennis_court, sala_estudos→study_room, coworking→coworking, cerca_eletrica→electric_fence, vigilante→security_guard, camera_seguranca→security_camera, agua_separada→separate_water_supply, gas_individual→individual_gas_meter, gas_separado→separate_gas_supply, elevador_social→passenger_elevator, elevador_servico→service_elevator, garagem→garage, garagem_rotativa→rotating_parking, gerador→generator, vaga_eletrico→ev_charging_spot, zelador→caretaker.

## API routes (T22)

| Old                                         | New                                         |
| ------------------------------------------- | ------------------------------------------- |
| POST /api/login, POST /api/logout, GET /api/me | /api/auth/login, /api/auth/logout, /api/auth/me |
| GET /api/login/config                       | /api/auth/config                            |
| POST /api/esqueci-senha, /api/redefinir-senha | /api/auth/forgot-password, /api/auth/reset-password |
| POST /api/usuarios                          | /api/users                                  |
| /api/imoveis, /api/imoveis/:id              | /api/properties, /api/properties/:id        |
| /api/imoveis/:id/fotos                      | /api/properties/:id/photos                  |
| PUT /api/imoveis/:id/fotos/ordem            | PUT /api/properties/:id/photos/order        |
| PUT, DELETE /api/imoveis/:id/fotos/:fotoId  | /api/properties/:id/photos/:photoId         |
| POST /api/imoveis/:id/fotos/remover         | POST /api/properties/:id/photos/delete      |
| POST /api/imoveis/:id/documentos            | /api/properties/:id/documents               |
| GET, DELETE /api/documentos/:id             | /api/documents/:id                          |
| POST /api/imoveis/:id/fechamento            | /api/properties/:id/closing                 |
| POST /api/imoveis/:id/solicitacoes-exclusao | /api/properties/:id/deletion-requests       |
| GET /api/solicitacoes-exclusao, POST …/:id/revisao | /api/deletion-requests, /api/deletion-requests/:id/review |
| GET /api/solicitacoes-edicao, POST …/:id/revisao   | /api/edit-requests, /api/edit-requests/:id/review |
| /api/contatos, /api/contatos/:id            | /api/contacts, /api/contacts/:id            |
| POST /api/contatos/:id/historico            | /api/contacts/:id/notes                     |
| POST /api/contatos/:id/vinculos             | /api/contacts/:id/links                     |
| /api/arquivo, /api/arquivo/:id              | /api/archive, /api/archive/:id              |
| POST /api/arquivo/:id/reabrir               | /api/archive/:id/reopen                     |
| GET /api/caracteristicas                    | /api/features                               |
| GET /api/opcoes-cadastro                    | /api/form-options                           |
| POST /api/geocodificacao                    | /api/geocoding                              |
| GET /api/integracoes/grupo-olx              | /api/integrations/olx                       |
| GET /api/arquivos/:nome                     | /api/files/:name                            |
| GET /api/publico/imoveis, …/:id (from T14)  | /api/public/properties, /api/public/properties/:id |
| GET /integracoes/grupo-olx.xml (from T14)   | /feeds/olx.xml                              |

JSON envelope: `{ sucesso, mensagem, dados, erros }` → `{ success, message, data, errors }`, plus `code` (stable error code, added in T23). Pagination fields: `total`, `page`, `total_paginas`→`total_pages`.

## Page routes (T22)

| Old                         | New                          |
| --------------------------- | ---------------------------- |
| /                           | / (property list)            |
| /imovel/novo                | /properties/new              |
| /imovel/[id]                | /properties/[id]             |
| /imovel/[id]/editar         | /properties/[id]/edit        |
| /imovel/[id]/midia          | /properties/[id]/media       |
| /contatos, /contatos/novo, /contatos/[id] | /contacts, /contacts/new, /contacts/[id] |
| /arquivo, /arquivo/[id]     | /archive, /archive/[id]      |
| /administracao              | /admin                       |
| /solicitacoes               | /requests                    |
| /solicitacoes-edicao        | /edit-requests               |
| /solicitacoes-exclusao      | /deletion-requests           |
| /usuarios/novo              | /users/new                   |
| /integracoes/grupo-olx      | /integrations/olx            |
| /esqueci-senha, /redefinir-senha | /forgot-password, /reset-password |
| /site/imovel/[id]           | /site/properties/[id]        |
| /site/quem-somos            | /site/about                  |
| /site/privacidade           | /site/privacy                |
| /site/midia/[nome]          | /site/media/[name]           |

## File names

Web components (`apps/web/app/components` → `apps/web/components` in T22): AutenticacaoLayout.module.css→AuthLayout.module.css, CabecalhoPainel→PanelHeader, CanalIcone→ChannelIcon, CaracteristicasCampos→FeatureFields, CaracteristicasDetalhe→FeatureList, CatalogoImoveis→PropertyCatalog, ContatoEditor→ContactEditor, DocumentosImovel→PropertyDocuments, ExcluirImovel→DeleteProperty, FichaArquivo→ArchiveDetails, FichaContato→ContactDetails, FichaImovel→PropertyDetails, FiltrosImoveis→PropertyFilters, FotoAmpliada→PhotoLightbox, GaleriaImovel→PropertyGallery, GaleriaVisual→GalleryGrid, GeocodificacaoEndereco→AddressGeocoding, GrupoOlx→OlxIntegration, ImovelForm→PropertyForm, LinkPublicoImovel→PublicPropertyLink, LocalizacaoImovel→PropertyLocation, LoginForm→LoginForm, MapaImoveis→PropertyMap, MenuPainel→PanelMenu, PrecosDetalhe→PriceList, RecuperarSenhaForm→ForgotPasswordForm, RegistrarFechamento→RegisterClosing, ResumoCard→SummaryCard, RevisarEdicao→ReviewEditRequest, RevisarExclusao→ReviewDeletionRequest, Sair→LogoutButton, UsuarioForm→UserForm, ValoresImovel→PropertyPrices, VinculosContatos→ContactLinks, VoltarImoveis→BackToProperties, tipos.ts→types.ts. Site: FatosImovel→PropertyFacts, Galeria→Gallery, MapaRegioes→RegionMap, MenuEmpresa→CompanyMenu, vitrine.css→showcase.css.

Web lib (`apps/web/lib`): agrupamento-mapa→map-clustering, api-client→api-client, api-server→(removed in T15), apresentacao-imovel→property-display, filtros-imoveis→property-filters, finalidades→purposes, formatacao→formatting, foto-url→photo-url, geocodificacao→geocoding, tipos→types, vitrine→showcase.

Core modules (`packages/core/src`, from the old API in T21): acessoContatos→contact-access, acessoImoveis→property-access, alterarImovel→update-property, arquivoSnapshot→archive-snapshot, arquivosLocais→local-files, caracteristicas→features, complementosImovel→property-details, configLogin→login-config, contatosVinculados→linked-contacts, email→email, fichaCompleta→property-full-details, filtrosImoveis→property-filters, grupoOlx→olx-feed, qualidadeImovel→listing-quality, regiaoPublica→public-region, senhas→passwords, validacoes/imovel→validation/property, validacoes/usuario→validation/user, validacoes/parametros→(removed: Zod parses params), db/transacao→db/transaction, db/unico→db/single-row. Use-case files created in T08–T14 are already English.
