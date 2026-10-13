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
