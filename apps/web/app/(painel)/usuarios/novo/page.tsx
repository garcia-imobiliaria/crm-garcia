import Link from "next/link";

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
		<main>
			<div className="crm-page-heading">
				<div>
					<p className="crm-eyebrow">USUÁRIO</p>
					<h1>Novo usuário</h1>
				</div>
				<Link className="crm-secondary" href="/usuarios">
					Voltar para usuários
				</Link>
			</div>
			<UsuarioForm />
		</main>
	);
}
