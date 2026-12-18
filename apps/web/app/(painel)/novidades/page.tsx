import { obterUsuario } from "@/lib/api-server";
import { dataDaNovidade } from "@/lib/novidades";
import { NOVIDADES, VERSAO } from "@/lib/versao";

export const metadata = { title: "Novidades | Garcia" };

/**
 * What changed in each version of the CRM, newest first, in plain language. Every role can open it.
 * Versions without notes show only their version and date.
 *
 * @returns The page.
 */
export default async function Novidades() {
	await obterUsuario();
	return (
		<main>
			<div className="crm-page-heading">
				<div>
					<p className="crm-eyebrow">ESPAÇO DE TRABALHO</p>
					<h1>Novidades</h1>
					<p>O que mudou no CRM. Você está na versão {VERSAO}.</p>
				</div>
			</div>
			<div className="crm-novidades">
				{NOVIDADES.map((novidade) => (
					<section key={novidade.versao} aria-labelledby={`versao-${novidade.versao}`}>
						<h2 id={`versao-${novidade.versao}`}>
							Versão {novidade.versao}{" "}
							<time dateTime={novidade.data}>{dataDaNovidade(novidade.data)}</time>
						</h2>
						{novidade.itens.length > 0 && (
							<ul>
								{novidade.itens.map((item) => (
									<li key={item}>{item}</li>
								))}
							</ul>
						)}
					</section>
				))}
			</div>
		</main>
	);
}
