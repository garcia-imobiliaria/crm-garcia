import Link from "next/link";

import AncoraNovidades from "@/app/components/AncoraNovidades";
import TrechosNovidade from "@/app/components/TrechosNovidade";
import { obterUsuario } from "@/lib/api-server";
import {
	dataDaNovidade,
	filtrarNovidades,
	lerArea,
	lerTrechos,
	versaoInicial,
} from "@/lib/novidades";
import { NOVIDADES, VERSAO } from "@/lib/versao";

import type { Area } from "@/lib/novidades";

export const metadata = { title: "Novidades | Garcia" };

/** Name of each area, as the filter and the chips show it. */
const NOMES_DAS_AREAS: Record<Area, string> = { painel: "Painel", site: "Site" };

/** The filter's choices; no area means everything. */
const FILTROS: { area: Area | null; nome: string; rota: string }[] = [
	{ area: null, nome: "Tudo", rota: "/novidades" },
	{ area: "painel", nome: NOMES_DAS_AREAS.painel, rota: "/novidades?area=painel" },
	{ area: "site", nome: NOMES_DAS_AREAS.site, rota: "/novidades?area=site" },
];

/**
 * What changed in each version of the CRM, newest first, in plain language, as one column of
 * foldable versions. `?area=` keeps only the lines of the panel or of the site, and `#<version>`
 * opens a version. Every role can open it.
 *
 * @param props - Page props.
 * @param props.searchParams - Query string of the request.
 *
 * @returns The page.
 */
export default async function Novidades({
	searchParams,
}: {
	searchParams: Promise<{ area?: string | string[] }>;
}) {
	await obterUsuario();
	const area = lerArea((await searchParams).area);
	const visiveis = filtrarNovidades(NOVIDADES, area);
	const inicial = versaoInicial(visiveis);
	return (
		<main>
			<div className="crm-novidades">
				<div className="crm-page-heading">
					<div>
						<h1>Novidades</h1>
						<p>O que mudou no CRM. Você está na versão {VERSAO}.</p>
					</div>
				</div>
				<nav className="crm-novidades-filtro" aria-label="Filtrar por área">
					{FILTROS.map((filtro) => (
						<Link
							key={filtro.nome}
							href={filtro.rota}
							aria-current={filtro.area === area ? "page" : undefined}
						>
							{filtro.nome}
						</Link>
					))}
				</nav>
				{/* The key folds the versions again when the filter changes. */}
				<div key={area ?? "tudo"} className="crm-novidades-versoes">
					{visiveis.map((novidade) => (
						<details
							key={novidade.versao}
							id={novidade.versao}
							open={novidade.versao === inicial}
							aria-labelledby={`versao-${novidade.versao}`}
						>
							<summary>
								<h2 id={`versao-${novidade.versao}`}>
									Versão <code>{novidade.versao}</code>{" "}
									<time dateTime={novidade.data}>{dataDaNovidade(novidade.data)}</time>
								</h2>
							</summary>
							<ul>
								{novidade.itens.map((item) => (
									<li key={item.texto}>
										<TrechosNovidade trechos={lerTrechos(item.texto)} />
										{area === null &&
											item.areas.map((areaDoItem) => (
												<span key={areaDoItem}>
													{" "}
													<span className="crm-novidades-area">{NOMES_DAS_AREAS[areaDoItem]}</span>
												</span>
											))}
									</li>
								))}
							</ul>
						</details>
					))}
				</div>
				<AncoraNovidades
					visiveis={visiveis.map((novidade) => novidade.versao)}
					todas={NOVIDADES.map((novidade) => novidade.versao)}
				/>
			</div>
		</main>
	);
}
