import Link from "next/link";
import { exigirPerfil, buscarApi } from "@/lib/api-server";
import { deletionRequestListResponse, editRequestListResponse } from "@crm/shared";

/**
 * Management hub for administrators and managers: request counters and, for administrators, the new-user shortcut.
 *
 * @returns The page.
 */
export default async function Gestao() {
	const u = await exigirPerfil(["administrador", "gerente"]);
	const [a, e] = await Promise.all([
		buscarApi("/solicitacoes-edicao", editRequestListResponse),
		buscarApi("/solicitacoes-exclusao", deletionRequestListResponse),
	]);
	return (
		<main>
			<div className="crm-page-heading">
				<div>
					<p className="crm-eyebrow">ESPAÇO DE TRABALHO</p>
					<h1>
						{u.perfil === "administrador"
							? "Administrador"
							: u.perfil === "gerente"
								? "Gerente"
								: "Minhas solicitações"}
					</h1>
					<p>Solicitações e ferramentas de gestão em um só lugar.</p>
				</div>
			</div>
			<div className="crm-management-grid">
				{(
					[
						...(u.perfil === "administrador"
							? [["/usuarios/novo", "Novo usuário", "Cadastrar acesso à equipe", null]]
							: []),
						["/solicitacoes-edicao", "Alterações", "Revisar alterações de imóveis", a?.total || 0],
						[
							"/solicitacoes-exclusao",
							"Exclusões",
							"Acompanhar pedidos de exclusão",
							e?.total || 0,
						],
						[
							"/administracao/imoveis-proprios",
							"Imóveis próprios",
							"Selecionar contatos e imóveis",
							null,
						],
					] as [string, string, string, number | null][]
				).map(([url, n, desc, total]) => (
					<Link className="crm-sheet crm-management-card" href={url} key={url}>
						<span className="crm-management-symbol" aria-hidden="true">
							{total ?? (n === "Novo usuário" ? "＋" : "⌂")}
						</span>
						<div>
							<h2>{n}</h2>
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
