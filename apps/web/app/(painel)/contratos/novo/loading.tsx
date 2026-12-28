import EsqueletoContrato from "@/app/components/EsqueletoContrato";

/**
 * Loading state of the new contract page, instead of leaving the list on screen. It is prefetched before
 * the role is checked, so it shows nothing about the contract or the user.
 *
 * @returns The outline of the contract form.
 */
export default function CarregandoNovoContrato() {
	return <EsqueletoContrato />;
}
