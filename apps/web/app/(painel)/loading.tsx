/**
 * Loading state of a panel page. It replaces only the content area; the side menu stays.
 *
 * @returns The rendered element.
 */
export default function Carregando() {
	return (
		<main aria-busy="true">
			<p role="status" className="text-gray-600">
				Carregando…
			</p>
		</main>
	);
}
