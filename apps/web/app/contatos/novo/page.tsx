import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import FichaContato from "@/app/components/FichaContato";
import { exigirPerfil } from "@/lib/api-server";

/**
 * New contact page.
 *
 * @returns The page.
 */
export default async function NovoContato() {
	await exigirPerfil(["administrador", "gerente", "corretor"]);
	return (
		<>
			<CabecalhoPainel />
			<main>
				<FichaContato />
			</main>
		</>
	);
}
