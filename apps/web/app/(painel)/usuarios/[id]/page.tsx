import Link from "next/link";
import { notFound } from "next/navigation";

import { userListResponse } from "@crm/shared";

import AcessoDaConta from "@/app/components/AcessoDaConta";
import UsuarioEdicaoForm from "@/app/components/UsuarioEdicaoForm";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";

/**
 * Edits a team account: name, role and whether it can sign in.
 *
 * @param props - Route props.
 * @param props.params - Route parameters with the account id.
 *
 * @returns The page.
 */
export default async function EditarUsuario({ params }: { params: Promise<{ id: string }> }) {
	const sessao = await exigirPerfil(["administrador"]);
	const { id } = await params;
	const { dados: contas } = await buscarApiObrigatoria("/usuarios", userListResponse);
	const conta = contas.find((candidata) => candidata.id === id);
	if (!conta) notFound();
	return (
		<main>
			<div className="crm-page-heading">
				<div>
					<p className="crm-eyebrow">USUÁRIO</p>
					<h1>{conta.nome}</h1>
					<p>{conta.email}</p>
				</div>
				<Link className="crm-secondary" href="/usuarios">
					Voltar para usuários
				</Link>
			</div>
			<UsuarioEdicaoForm conta={conta} propria={conta.id === sessao.id} />
			<AcessoDaConta conta={conta} />
		</main>
	);
}
