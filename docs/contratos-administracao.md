# Administration agreements

Rental agreements support `com_administracao`, enabled by default in both rental forms. Sale and vacation-rental requests reject this flag when true.

Saving captures an immutable `administracao` snapshot inside the agreement version: owners, selected/linked spouses, bank details for remittance, property address, rent, purpose and signing date. Downloads never consult current contact bank details. Saving another version refreshes its snapshot; older versions stay unchanged. External rental agreements use registry owner/property data and the local signing date. Their purpose refers to the attached rental contract.

The supplied agency template is retained at `apps/api/modelos/contratos/administracao.docx`. The generator modifies only document-body variable slots and repeats the original signature blocks for additional owners and spouses. The original 50% intermediation and 10% administration clauses remain unchanged. Missing bank/identity data blocks administration downloads with a corrective message; it does not block saving a draft or downloading the main agreement.

Management downloads use the existing authorized endpoint with `?tipo=administracao`, optionally `&versao=N`. Supported formats are DOCX and PDF. Brokers cannot download the administration document and responses omit its bank snapshot. Every snapshot participant remains subject to contact access checks.

The contract list groups dates, main files and administration files. Edit/delete are in the last column. PDF-only external files cannot offer a Word source.

Tests cover validation, original-template filling, optional administration, external rentals, immutable remittance history, permissions, not-found responses, concurrent saves and desktop/mobile UI. PDF conversion requires LibreOffice as configured in `LIBREOFFICE_BIN`.
