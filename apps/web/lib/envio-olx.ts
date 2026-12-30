import type { OlxFeedData } from "@crm/shared";

const DATA = new Intl.DateTimeFormat("pt-BR", {
	dateStyle: "short",
	timeZone: "America/Fortaleza",
});
const HORA = new Intl.DateTimeFormat("pt-BR", {
	hour: "2-digit",
	minute: "2-digit",
	timeZone: "America/Fortaleza",
});

/**
 * Whether listings are going to Grupo OLX, in words.
 *
 * @param ligado - Whether the portal can read the listings.
 * @param leitura - The portal's last reading.
 *
 * @returns The title and the sentence under it.
 */
export function situacaoDoEnvio(
	ligado: boolean,
	leitura: OlxFeedData["ultima_leitura"],
): { titulo: string; detalhe: string } {
	if (!ligado)
		return {
			titulo: "Envio desligado",
			detalhe: "Nada vai para os portais. Esta página mostra o que iria com o envio ligado.",
		};
	const titulo = "Envio ligado";
	if (!leitura) return { titulo, detalhe: "O portal ainda não leu os anúncios." };
	const lidoEm = new Date(leitura.lido_em);
	const quando = `${DATA.format(lidoEm)}, às ${HORA.format(lidoEm)}`;
	if (!leitura.anuncios)
		return { titulo, detalhe: `Em ${quando}, o portal tentou ler e não havia anúncio pronto.` };
	const anuncios = leitura.anuncios === 1 ? "1 anúncio" : `${String(leitura.anuncios)} anúncios`;
	return { titulo, detalhe: `O portal leu ${anuncios} em ${quando}.` };
}
