/** Nacionalidades sugeridas (masculino, feminino); qualquer outro texto continua válido. */
const NACIONALIDADES = [
	["Brasileiro", "Brasileira"],
	["Português", "Portuguesa"],
	["Argentino", "Argentina"],
	["Francês", "Francesa"],
	["Italiano", "Italiana"],
	["Espanhol", "Espanhola"],
	["Alemão", "Alemã"],
	["Chileno", "Chilena"],
	["Uruguaio", "Uruguaia"],
	["Ucraniano", "Ucraniana"],
] as const;

/**
 * Sugestões de nacionalidade na forma do tratamento.
 *
 * @param tratamento - `masculino` ou `feminino`; outro valor usa a forma masculina.
 *
 * @returns Opções do seletor com busca.
 */
export function opcoesNacionalidade(tratamento: string) {
	return NACIONALIDADES.map(([masculino, feminino]) => {
		const valor = tratamento === "feminino" ? feminino : masculino;
		return { value: valor, label: valor };
	});
}

/**
 * Ajusta a nacionalidade ao tratamento: o padrão brasileiro (ou vazio) vira "Brasileiro" ou
 * "Brasileira", e qualquer outro texto é só aparado e posto com inicial maiúscula.
 *
 * @param valor - Nacionalidade atual.
 * @param tratamento - `masculino` ou `feminino`.
 *
 * @returns A nacionalidade ajustada.
 */
export function ajustarNacionalidade(valor: string, tratamento: string): string {
	const texto = valor.trim();
	if (!texto || /^brasileir[oa]$/i.test(texto)) {
		if (tratamento === "feminino") return "Brasileira";
		return tratamento === "masculino" ? "Brasileiro" : texto;
	}
	return texto.charAt(0).toLocaleUpperCase("pt-BR") + texto.slice(1);
}
