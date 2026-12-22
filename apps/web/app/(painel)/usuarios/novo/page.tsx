import UsuarioForm from "@/app/components/UsuarioForm";
import { exigirPerfil } from "@/lib/api-server";

/**
 * New user page, for administrators.
 *
 * @returns The page.
 */
export default async function NovoUsuario() {
	await exigirPerfil(["administrador"]);
	return (
		<main className="p-4 sm:p-8 bg-(--fundo-f9fafb) min-h-screen">
			<h1 className="text-2xl font-bold mb-5">Novo usuário</h1>
			<UsuarioForm />
		</main>
	);
}
