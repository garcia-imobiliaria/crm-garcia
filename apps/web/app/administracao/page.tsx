import Link from "next/link";
import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import { exigirPerfil, buscarApi } from "@/lib/api-server";
import type { SolicitacaoEdicao, SolicitacaoExclusao } from "@/lib/tipos";
import type { RespostaPaginada } from "@crm/shared";
export default async function Gestao() {
	const u = await exigirPerfil(["administrador", "gerente"]);
	const [a, e] = await Promise.all([
		buscarApi<RespostaPaginada<SolicitacaoEdicao>>("/solicitacoes-edicao"),
		buscarApi<RespostaPaginada<SolicitacaoExclusao>>("/solicitacoes-exclusao"),
	]);
	return (
		<>
			<CabecalhoPainel />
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
							[
								"/solicitacoes-edicao",
								"Alterações",
								"Revisar alterações de imóveis",
								a?.total || 0,
							],
							[
								"/solicitacoes-exclusao",
								"Exclusões",
								"Acompanhar pedidos de exclusão",
								e?.total || 0,
							],
							...(u.perfil === "administrador"
								? [["/usuarios/novo", "Novo usuário", "Cadastrar acesso à equipe", null]]
								: []),
						] as [string, string, string, number | null][]
					).map(([url, n, desc, total]) => (
						<Link className="crm-sheet crm-management-card" href={url} key={url}>
							<span className="crm-management-symbol">{total ?? "＋"}</span>
							<h2>{n}</h2>
							<p>{desc}</p>
							<span>Acessar ↗</span>
						</Link>
					))}
				</div>
			</main>
		</>
	);
}
