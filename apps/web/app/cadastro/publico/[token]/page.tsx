import FichaPublica from "@/app/components/cadastro/FichaPublica";

export const metadata = {
	title: "Ficha cadastral | Garcia Negócios Imobiliários",
	robots: { index: false, follow: false },
};

/**
 * Public ficha cadastral, opened by a link; the form loads in the browser so that each client's
 * address, not the server's, counts for the rate limits.
 *
 * @param props - Page props.
 * @param props.params - Route parameters.
 *
 * @returns The page.
 */
export default async function FichaPublicaPagina({
	params,
}: {
	params: Promise<{ token: string }>;
}) {
	const { token } = await params;
	return (
		<main className="crm-public-shell">
			<FichaPublica token={token} />
		</main>
	);
}
