#!/bin/sh
# LibreOffice de mentira para as pilhas de teste: grava um PDF mínimo e válido com o nome do .docx ou .xlsx
# recebido, como `soffice --headless --convert-to pdf --outdir <pasta> <arquivo>` faria.
saida=""
while [ $# -gt 1 ]; do
	[ "$1" = "--outdir" ] && saida="$2"
	shift
done
nome=$(basename "$1")
nome=${nome%.*}
printf '%%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj\ntrailer<</Root 1 0 R>>\n%%%%EOF\n' > "$saida/$nome.pdf"
