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
		<main>
			<FichaContato />
		</main>
	);
}
