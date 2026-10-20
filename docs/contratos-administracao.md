# Administration agreements

Rental agreements support `com_administracao`, enabled by default in both rental forms. Sale and vacation-rental requests reject this flag when true.

Saving captures an immutable `administracao` snapshot inside the agreement version: owners, selected/linked spouses, bank details for remittance, property address, rent, purpose and signing date. Downloads never consult current contact bank details. Saving another version refreshes its snapshot; older versions stay unchanged. External rental agreements use registry owner/property data and the local signing date. Their purpose refers to the attached rental contract.

The supplied agency template is retained at `apps/api/modelos/contratos/administracao.docx`. The generator modifies only document-body variable slots and repeats the original signature blocks for additional owners and spouses. The original 50% intermediation and 10% administration clauses remain unchanged. Missing bank/identity data blocks administration downloads with a corrective message; it does not block saving a draft or downloading the main agreement.

Management downloads use the existing authorized endpoint with `?tipo=administracao`, optionally `&versao=N`. Supported formats are DOCX and PDF. Brokers cannot download the administration document and responses omit its bank snapshot. Every snapshot participant remains subject to contact access checks.

The contract list uses one compact column with a detail pane. A month selector estimates scheduled rent and administration fees, independently of payments actually received. The detail pane contains parties, dates, files, insurance metadata, location and version history. Edit/delete remain available above the detail header. PDF-only external files cannot offer a Word source.

The base download menu also offers the administration DOCX. It preserves the original document layout and replaces variable slots with uppercase red placeholders, without querying contacts or properties. Inspection templates remain pending the agency spreadsheets.

Tests cover validation, original-template filling, optional administration, external rentals, immutable remittance history, permissions, not-found responses, concurrent saves and desktop/mobile UI. PDF conversion requires LibreOffice as configured in `LIBREOFFICE_BIN`.

## Ajustes de repasse e imóveis próprios — 19/10/2026

- O método de repasse é uma preferência do contato (`dados_bancarios.repasse_metodo`), editável por quem já pode gerenciar seus dados bancários. Não é selecionado no contrato.
- Cada versão de locação captura separadamente o método e os dados de cada proprietário. Alterações posteriores no contato não reescrevem versões históricas.
- O percentual vem de `imovel_proprietarios.percentual`, exatamente como cadastrado no imóvel. Não se divide novamente pelo número de partes do contrato.
- No ADM, os rótulos da qualificação são regulares e os valores em negrito. O repasse começa pelo nome e percentual; não repete titular ou CPF/CNPJ. Pix mostra apenas a chave; transferência mostra banco, agência e conta.
- Imóveis próprios mostra Nivaldo Garcia Neto, a imobiliária e os contatos adicionados explicitamente, com seleção de todos ou de imóveis individuais na lateral. Regras antigas vazias de outros contatos não lotam a listagem.
