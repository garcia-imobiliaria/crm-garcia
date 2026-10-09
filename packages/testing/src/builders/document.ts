import { faker } from "../faker";

/**
 * A minimal valid PDF (starts with `%PDF-`), unique per call so duplicates are detectable.
 *
 * @returns The bytes of the document.
 */
export function buildDocumentPdf(): Uint8Array {
	const marker = faker.string.alphanumeric(12);
	return new TextEncoder().encode(
		`%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n% ${marker}\ntrailer<</Root 1 0 R>>\n%%EOF`,
	);
}
