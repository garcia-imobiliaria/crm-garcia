import Link from "next/link";

import { requestCountsResponse } from "@crm/shared";

import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";

/**
 * Broker's request hub: own edit and deletion requests, with how many wait and how many were just
 * decided.
 *
 * @returns The page.
 */
export default async function MinhasSolicitacoes() {
	await exigirPerfil(["corretor"]);
	const { edicao, exclusao } = (
		await buscarApiObrigatoria("/solicitacoes/contagens", requestCountsResponse)
	).dados;
	return (
		<main>
			<div className="crm-page-heading">
				<div>
					<p className="crm-eyebrow">ESPAÇO DE TRABALHO</p>
					<h1>Minhas solicitações</h1>
					<p>O que você pediu à gestão e o que ela decidiu.</p>
				</div>
			</div>
			<div className="crm-management-grid">
				{(
					[
						["/solicitacoes-edicao", "Alterações", "Acompanhar solicitações de alteração", edicao],
						[
							"/solicitacoes-exclusao",
							"Exclusões",
							"Acompanhar solicitações de exclusão",
							exclusao,
						],
					] as const
				).map(([url, rotulo, descricao, { pendentes, novas }]) => (
					<Link className="crm-sheet crm-management-card" href={url} key={url}>
						<span className="crm-management-symbol" aria-hidden="true">
							{pendentes}
						</span>
						<div>
							<h2>{rotulo}</h2>
							<p>{descricao}</p>
							<p>
								{pendentes === 1 ? "1 aguarda decisão" : `${String(pendentes)} aguardam decisão`}
							</p>
						</div>
						{novas > 0 && (
							<span className="crm-pill crm-request-new ml-auto">
								{novas === 1 ? "1 decisão nova" : `${String(novas)} decisões novas`}
							</span>
						)}
					</Link>
				))}
			</div>
		</main>
	);
}
