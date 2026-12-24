import { motivosForaDoSite } from "@/lib/publicacao";

import CompartilharImovel from "./CompartilharImovel";

import type { Imovel } from "@/lib/tipos";

/**
 * Public link of a property: open or share it when the property is on the site; otherwise, why it
 * cannot be sent and who to ask.
 *
 * @param props - Component props.
 * @param props.imovel - Property being shown.
 * @param props.podePublicar - Whether the user may turn "Publicar no site" on.
 *
 * @returns The rendered element.
 */
export default function LinkPublicoImovel({
	imovel,
	podePublicar,
}: {
	imovel: Imovel & { id: string };
	podePublicar: boolean;
}) {
	const motivos = motivosForaDoSite(imovel);
	const base = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
	const caminho = `${base}/site/imovel/${imovel.id}`;
	return (
		<section className="crm-sheet crm-public-link" aria-labelledby="imovel-no-site">
			<h2 id="imovel-no-site">Imóvel no site</h2>
			{motivos.length === 0 ?
				<>
					<p className="crm-muted">Compartilhe a página deste imóvel com seu cliente.</p>
					<div className="crm-public-link-actions">
						<a className="crm-primary" href={caminho} target="_blank" rel="noopener noreferrer">
							Abrir no site ↗
						</a>
						<CompartilharImovel imovel={imovel} className="crm-secondary" />
					</div>
					{!base && (
						<small className="crm-muted">
							Na versão local, o link só abre em um computador com acesso a este servidor.
						</small>
					)}
				</>
			:	<div className="crm-muted">
					<p>Este imóvel não está no site e não pode ser enviado.</p>
					<ul>
						{motivos.map((motivo) => (
							<li key={motivo}>{motivo}</li>
						))}
					</ul>
					{!podePublicar && <p>Peça à gestão ou a quem cadastrou o imóvel.</p>}
				</div>
			}
		</section>
	);
}
