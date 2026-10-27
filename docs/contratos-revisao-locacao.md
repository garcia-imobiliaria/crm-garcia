# Rental document revision

Generated rentals preserve the reference typography while correcting the requested punctuation, accents and tenant gender/number agreement. Only included water/gas are listed in parentheses after the condominium condition. Monetary values and terms retain their numeric and written forms.

`Todos` is the default index for new agreements (migration 022). It keeps the reference list `(IGPM ou IGP ou IPC, etc.)`; choosing a specific index substitutes that list. Existing agreement data is not migrated.

Signature dates use the actual registered date, formatted as `João Pessoa, 17 de outubro de 2026.`, bold and right aligned. Paragraphs have explicit spacing, signature blocks have additional separation, and witnesses have a heading. A residual drawing in the agency paragraph is removed. Rental documents use one section, a zero header margin and normal line height around the centered inline logo. This prevents LibreOffice from clipping the image. Clause headings have space before and one line of space after; signature rows are kept together and the witnesses heading is 13 pt bold.

Regression coverage: generated Word XML, wording, utility combinations, gender and number, settings API version checks, and browser creation/editing with index selection.


PDF conversion uses a content hash of the unpacked DOCX (ZIP timestamps are ignored), memory single-flight and a private disk cache. A repeat request, including after restart, reuses the PDF. Changed document content invalidates the cache. Two isolated LibreOffice profiles can run concurrently. Files expire after seven days; periodic cleanup caps the cache at 256 MiB. Every HTTP request still runs the existing authentication and document-access checks. The cache must never be exposed as static files.

Production requires LibreOffice and a writable persistent private volume mounted at `PDF_CACHE_DIR` (default `data/contratos-pdf` relative to the API working directory). The first conversion still invokes LibreOffice; subsequent downloads and previews reuse the result. Each deployment should preserve the cache volume. If fonts or the converter version are changed, clear that volume to regenerate documents. An unwritable cache does not block the download, but removes persistence and its performance benefit.

ADM downloads now allow an editable draft with missing banking fields in uppercase red placeholders. Existing values and saved version snapshots are preserved. Missing owner identity still produces a validation error. The panel handles failed document requests visibly instead of downloading JSON as a file.


## Revisão de 19/10/2026 — ADM e repasse

- Locação: títulos das cláusulas têm espaço de uma linha abaixo (240 twips), além do espaço acima.
- ADM: qualificação dos locadores em negrito, com estado civil, profissão, endereço e telefone em linhas separadas. Um espaço separa os proprietários e seus blocos de repasse.
- A data usa `João Pessoa, 20 de maio de 2026.`, em negrito e alinhada à direita. Assinaturas reutilizam as células do modelo de locação, com cônjuges ao lado, testemunhas identificadas e linha/nome/CPF mantidos juntos.
- Cadastro e edição da locação, inclusive externa, permitem escolher o método de repasse aos proprietários: transferência bancária (padrão), Pix, dinheiro, cheque ou boleto. Esse campo é independente da forma de pagamento do aluguel.
- O ADM de Pix exibe somente a chave; transferência exibe banco, agência, conta e titular. Dinheiro, cheque e boleto não exigem conta bancária.
- Cada bloco inicia com nome e participação cadastrada no imóvel. O servidor captura método, percentual e dados do contato na versão do contrato. Dados ausentes aparecem como campos vermelhos na minuta; percentuais não são presumidos ou divididos automaticamente.
- Contratos antigos preservam seus dados. Para capturar método e percentuais novos, editar e salvar uma nova versão. Arquivos externos anexados permanecem inalterados.
