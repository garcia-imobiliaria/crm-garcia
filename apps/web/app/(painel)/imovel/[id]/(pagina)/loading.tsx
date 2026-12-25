import EsqueletoFicha from "@/app/components/EsqueletoFicha";

/**
 * Loading state of the property page. The route group keeps it away from `editar` and `midia`.
 * It is prefetched before the role is checked, so it shows nothing about the property or the user.
 *
 * @returns The outline of the property page.
 */
export default function CarregandoImovel() {
	return <EsqueletoFicha />;
}
