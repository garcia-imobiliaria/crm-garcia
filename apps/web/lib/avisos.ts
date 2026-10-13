/** Textos dos avisos que um redirecionamento pede à listagem com `?aviso=<código>`. */
const AVISOS = new Map([["sem-permissao", "Você não tem permissão para acessar aquela página."]]);

/**
 * Texto do aviso pedido pelo parâmetro `aviso` da URL.
 *
 * @param valor - Valor do parâmetro como chega em `searchParams`; vale o primeiro quando repetido.
 *
 * @returns O texto para mostrar, ou null quando não há aviso ou o código é desconhecido.
 */
export function textoAviso(valor: string | string[] | undefined): string | null {
	const codigo = Array.isArray(valor) ? valor[0] : valor;
	return (codigo !== undefined && AVISOS.get(codigo)) || null;
}

/**
 * Endereço relativo sem um parâmetro de busca, para trocar a URL sem recarregar a página.
 *
 * @param endereco - URL absoluta atual, como `window.location.href`.
 * @param nome - Parâmetro a retirar (todas as ocorrências).
 *
 * @returns Caminho, demais parâmetros e âncora.
 */
export function semParametro(endereco: string, nome: string): string {
	const url = new URL(endereco);
	url.searchParams.delete(nome);
	return `${url.pathname}${url.search}${url.hash}`;
}

/** Status que um fechamento deixa no imóvel, por modalidade, e o texto que o confirma. */
const FECHAMENTOS = new Map([
	["venda", { status: "vendido", texto: "Venda registrada e enviada ao Arquivo." }],
	["aluguel", { status: "alugado", texto: "Locação registrada e enviada ao Arquivo." }],
]);

/**
 * Confirmação por escrito de um fechamento, mostrada só quando o status atual do imóvel
 * comprova a modalidade registrada (um endereço antigo com o parâmetro não engana a ficha).
 *
 * @param modalidade - Modalidade registrada (`venda` ou `aluguel`), lida da URL.
 * @param status - Status atual do imóvel.
 *
 * @returns O texto da confirmação, ou null quando não se aplica.
 */
export function confirmacaoFechamento(
	modalidade: string | null,
	status: string | null | undefined,
): string | null {
	const fechamento = modalidade === null ? undefined : FECHAMENTOS.get(modalidade);
	return fechamento !== undefined && fechamento.status === status ? fechamento.texto : null;
}
