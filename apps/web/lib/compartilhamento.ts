/**
 * Sinais que o WhatsApp lê como formatação (negrito, itálico, riscado e monoespaçado) e os
 * parecidos que ficam no lugar deles: não há como escapá-los.
 */
const SEM_FORMATACAO: Record<string, string> = { "*": "∗", "_": "ˍ", "~": "∼", "`": "ˋ" };

/** O que o texto enviado ao cliente diz do imóvel. */
export interface ImovelEnviado {
	titulo: string;
	bairro?: string | null;
	cidade?: string | null;
}

/**
 * Texto que o corretor envia ao cliente, com o título em negrito. Não leva preço nem nome de quem
 * envia.
 *
 * @param imovel - Título, bairro e cidade do imóvel.
 * @param imovel.titulo - Título do imóvel.
 * @param imovel.bairro - Bairro, quando informado.
 * @param imovel.cidade - Cidade, quando informada.
 * @param link - Endereço da página pública.
 *
 * @returns O texto, sem a linha do lugar quando não há bairro nem cidade.
 */
export function textoDoCompartilhamento(
	{ titulo, bairro, cidade }: ImovelEnviado,
	link: string,
): string {
	// O negrito do WhatsApp não atravessa linhas nem aceita espaço junto do asterisco.
	const negrito = titulo
		.replaceAll(/\s+/g, " ")
		.trim()
		.replaceAll(/[*_~`]/g, (sinal) => SEM_FORMATACAO[sinal] ?? sinal);
	const lugar = [bairro, cidade]
		.map((parte) => parte?.trim())
		.filter(Boolean)
		.join(", ");
	return ["Olá! Veja este imóvel da Garcia:", `*${negrito}*`, lugar, link]
		.filter(Boolean)
		.join("\n");
}

/**
 * Endereço que abre o WhatsApp com o texto pronto, para o corretor escolher a conversa.
 *
 * @param texto - Mensagem.
 *
 * @returns O endereço `wa.me` sem número de destino.
 */
export const linkDoWhatsApp = (texto: string): string =>
	`https://wa.me/?text=${encodeURIComponent(texto)}`;
