/**
 * How a count of rooms or parking spaces is shown: zero is never shown, and a count nobody filled
 * in is a dash where the team should notice the gap, or nothing for the public.
 *
 * @param valor - Count of quartos, suítes, banheiros or vagas.
 * @param ausente - What a missing count becomes: `traco` in the panel, `oculta` on the site.
 *
 * @returns The count, `—` for a missing one shown as a dash, or null when nothing is shown.
 */
export function contagemExibida(valor: number | null | undefined, ausente: "traco" | "oculta") {
	if (valor === null || valor === undefined) return ausente === "traco" ? "—" : null;
	return valor === 0 ? null : valor;
}

/**
 * How many listings an average price per m² was taken from.
 *
 * @param total - Size of the sample; missing means none.
 *
 * @returns The count with its noun, such as `1 anúncio comparável`.
 */
export function anunciosComparaveis(total: number | null | undefined): string {
	return total === 1 ? "1 anúncio comparável" : `${String(total ?? 0)} anúncios comparáveis`;
}
