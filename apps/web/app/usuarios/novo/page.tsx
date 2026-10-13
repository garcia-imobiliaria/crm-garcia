import { exigirPerfil } from "@/lib/api-server";
import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import UsuarioForm from "@/app/components/UsuarioForm";

/**
 * New user page, for administrators.
 *
 * @returns The page.
 */
export default async function NovoUsuario() {
	await exigirPerfil(["administrador"]);
	return (
		<>
			<CabecalhoPainel />
			<main className="p-4 sm:p-8 bg-gray-50 min-h-screen">
				<h1 className="text-2xl font-bold mb-5">Novo usuário</h1>
				<UsuarioForm />
			</main>
		</>
	);
}
