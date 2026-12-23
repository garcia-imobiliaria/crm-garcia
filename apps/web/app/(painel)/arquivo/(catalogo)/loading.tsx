import EsqueletoCatalogo from "@/app/components/EsqueletoCatalogo";

/**
 * Loading state of the archive catalog. It sits in its own route group so that the file of one
 * archived property does not open with the outline of the list.
 *
 * @returns The outline of the catalog.
 */
export default function CarregandoArquivo() {
	return <EsqueletoCatalogo titulo="Arquivo" arquivo />;
}
