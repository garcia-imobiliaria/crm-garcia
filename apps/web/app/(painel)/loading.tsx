/**
 * Loading state of a panel page. It replaces only the content area; the side menu stays.
 *
 * @returns The rendered element.
 */
export default function Carregando() {
	return (
		<main aria-busy="true">
			<p role="status" className="text-(--texto-4a5565)">
				Carregando…
			</p>
		</main>
	);
}
