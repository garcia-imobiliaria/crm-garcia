import Link from "next/link";

import { requestCountsResponse } from "@crm/shared";

import { buscarApi, exigirPerfil } from "@/lib/api-server";

/**
 * Management hub for administrators and managers: request counters and, for administrators, the new-user shortcut.
 *
 * @returns The page.
 */
export default async function Gestao() {
	const usuario = await exigirPerfil(["administrador", "gerente"]);
	const contagens = await buscarApi("/solicitacoes/contagens", requestCountsResponse);
	return (
		<main>
			<div className="crm-page-heading">
				<div>
					<p className="crm-eyebrow">ESPAÇO DE TRABALHO</p>
					<h1>
						{usuario.perfil === "administrador" ?
							"Administrador"
						: usuario.perfil === "gerente" ?
							"Gerente"
						:	"Minhas solicitações"}
					</h1>
					<p>Solicitações e ferramentas de gestão em um só lugar.</p>
				</div>
			</div>
			<div className="crm-management-grid">
				{(
					[
						...(usuario.perfil === "administrador" ?
							[["/usuarios", "Usuários", "Perfis e acesso da equipe", null]]
						:	[]),
						[
							"/solicitacoes-edicao",
							"Alterações",
							"Revisar solicitações de alteração",
							contagens?.dados.edicao.pendentes ?? 0,
						],
						[
							"/solicitacoes-exclusao",
							"Exclusões",
							"Revisar solicitações de exclusão",
							contagens?.dados.exclusao.pendentes ?? 0,
						],
						[
							"/administracao/imoveis-proprios",
							"Imóveis próprios",
							"Selecionar contatos e imóveis",
							null,
						],
					] as [string, string, string, number | null][]
				).map(([url, rotulo, desc, total]) => (
					<Link className="crm-sheet crm-management-card" href={url} key={url}>
						<span className="crm-management-symbol" aria-hidden="true">
							{total ?? (rotulo === "Usuários" ? "☺" : "⌂")}
						</span>
						<div>
							<h2>{rotulo}</h2>
							<p>{desc}</p>
						</div>
						<span className="crm-management-arrow" aria-hidden="true">
							→
						</span>
					</Link>
				))}
			</div>
		</main>
	);
}
