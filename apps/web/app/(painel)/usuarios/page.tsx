import Link from "next/link";

import { userListResponse } from "@crm/shared";

import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";
import { NOMES_PERFIS, situacaoDaConta } from "@/lib/perfis";

/**
 * Team accounts for administrators: role and status of each, with a link to edit it.
 *
 * @returns The page.
 */
export default async function Usuarios() {
	const sessao = await exigirPerfil(["administrador"]);
	const { dados: contas } = await buscarApiObrigatoria("/usuarios", userListResponse);
	return (
		<main>
			<div className="crm-page-heading">
				<div>
					<p className="crm-eyebrow">ADMINISTRAÇÃO</p>
					<h1>Usuários</h1>
					<p>Quem acessa o painel, com o perfil e a situação de cada conta.</p>
				</div>
				<Link className="crm-primary" href="/usuarios/novo">
					Novo usuário
				</Link>
			</div>
			<div className="crm-sheet crm-usuarios">
				<table>
					<thead>
						<tr>
							<th scope="col">Nome</th>
							<th scope="col">E-mail</th>
							<th scope="col">Perfil</th>
							<th scope="col">Situação</th>
						</tr>
					</thead>
					<tbody>
						{contas.map((conta) => (
							<tr key={conta.id} className={conta.ativo ? undefined : "crm-usuario-inativo"}>
								<td>
									<Link
										href={`/usuarios/${conta.id}`}
										aria-label={`Editar ${conta.nome}${conta.id === sessao.id ? " (você)" : ""}`}
									>
										{conta.nome}
										{conta.id === sessao.id && " (você)"}
									</Link>
								</td>
								<td>{conta.email}</td>
								<td>{NOMES_PERFIS[conta.perfil]}</td>
								<td>{situacaoDaConta(conta)}</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</main>
	);
}
