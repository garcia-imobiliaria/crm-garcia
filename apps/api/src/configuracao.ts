// Leitura e validação das variáveis de ambiente da API. Funções puras: recebem o ambiente.
import net from "node:net";

/** Valor de `trust proxy` do Express: saltos, lista de endereços ou nenhuma confiança. */
export type ConfiancaProxy = number | string[] | false;

/** Nomes de sub-redes que o Express reconhece em `trust proxy`. */
const NOMES_PROXY = ["loopback", "linklocal", "uniquelocal"];

const ORIGEM_LOCAL = "http://localhost:3001";

/**
 * Indica se um item de `TRUST_PROXY` é um endereço IP, uma sub-rede CIDR ou um nome do Express.
 *
 * @param item - Um item da lista, sem espaços.
 *
 * @returns Verdadeiro quando o Express o aceita como proxy confiável.
 */
function enderecoProxyValido(item: string): boolean {
	if (NOMES_PROXY.includes(item)) return true;
	const [ip = "", prefixo, ...resto] = item.split("/");
	const versao = net.isIP(ip);
	if (versao === 0 || resto.length > 0) return false;
	if (prefixo === undefined) return true;
	const bits = Number(prefixo);
	return /^\d+$/.test(prefixo) && bits <= (versao === 4 ? 32 : 128);
}

/**
 * Separa uma lista de variável de ambiente por vírgula, sem espaços nem itens vazios.
 *
 * @param valor - Conteúdo da variável.
 *
 * @returns Os itens.
 */
function lista(valor: string | undefined): string[] {
	return (valor ?? "")
		.split(",")
		.map((item) => item.trim())
		.filter(Boolean);
}

/**
 * Interpreta `TRUST_PROXY` sem lançar erro.
 *
 * @param valor - Conteúdo de `TRUST_PROXY`.
 *
 * @returns O valor para o Express, ou a mensagem do problema.
 */
function lerProxy(valor: string | undefined): { valor: ConfiancaProxy } | { erro: string } {
	const texto = valor?.trim() ?? "";
	if (texto === "") return { valor: false };
	if (/^\d+$/.test(texto) && Number(texto) >= 1) return { valor: Number(texto) };
	const itens = texto.split(",").map((item) => item.trim());
	if (itens.every(enderecoProxyValido)) return { valor: itens };
	return {
		erro: `TRUST_PROXY inválido (${texto}): use o número de proxies à frente da API (ex.: 1) ou uma lista de IPs, sub-redes ou loopback, linklocal e uniquelocal.`,
	};
}

/**
 * Interpreta `TRUST_PROXY`: quantos proxies (ou quais endereços) estão à frente da API e podem
 * informar o endereço do cliente em `X-Forwarded-For`. Nunca confia em qualquer origem (`true`).
 *
 * @param valor - Conteúdo de `TRUST_PROXY`: um número de saltos (ex.: `1`) ou uma lista separada
 *   por vírgula de IPs, sub-redes CIDR e `loopback`, `linklocal` ou `uniquelocal`.
 *
 * @returns O valor para `app.set("trust proxy", ...)`; `false` quando vazio.
 *
 * @throws {Error} Quando o valor não é uma contagem positiva nem uma lista de endereços válida.
 */
export function confiancaProxy(valor: string | undefined): ConfiancaProxy {
	const lido = lerProxy(valor);
	if ("erro" in lido) throw new Error(lido.erro);
	return lido.valor;
}

/**
 * Origens que podem chamar a API pelo navegador (CORS).
 *
 * @param valor - Conteúdo de `CORS_ORIGINS`, separado por vírgula.
 *
 * @returns As origens; o painel local quando vazio.
 */
export function origensCors(valor: string | undefined): string[] {
	const origens = lista(valor);
	return origens.length > 0 ? origens : [ORIGEM_LOCAL];
}
