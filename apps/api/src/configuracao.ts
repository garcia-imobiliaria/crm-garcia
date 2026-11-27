// Leitura e validação das variáveis de ambiente da API. Funções puras: recebem o ambiente.
import net from "node:net";

import { CHAVE } from "@crm/domain/src/armazenamento/drivers";

/** Variáveis de ambiente, como `process.env`. */
export type Ambiente = Readonly<Partial<Record<string, string>>>;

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

/**
 * Indica se o texto é uma URL HTTPS.
 *
 * @param texto - Texto a conferir.
 *
 * @returns Verdadeiro para `https://...` válido.
 */
function https(texto: string | undefined): boolean {
	return URL.canParse(texto ?? "") && new URL(texto ?? "").protocol === "https:";
}

/**
 * Segredo que assina as sessões. `server.ts` recusa iniciar sem ele (`problemasDeConfiguracao`),
 * então a falta aqui é erro interno.
 *
 * @returns O valor de `JWT_SECRET`.
 */
export function segredoJwt(): string {
	const segredo = process.env.JWT_SECRET;
	if (!segredo) throw new Error("JWT_SECRET ausente.");
	return segredo;
}

/** Variáveis que o driver S3 do Bun precisa. */
const VARIAVEIS_S3 = ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"];

/**
 * Problemas do armazenamento: driver, prefixo, limite e, na Vercel, o disco (que não guarda
 * nada entre chamadas). Valem em qualquer ambiente, porque um armazenamento quebrado só
 * apareceria no primeiro envio.
 *
 * @param env - Variáveis de ambiente.
 *
 * @returns Mensagens em pt-BR, uma por problema.
 */
function problemasDeArmazenamento(env: Ambiente): string[] {
	const problemas: string[] = [];
	const driver = env.ARMAZENAMENTO?.trim() || "disco";
	if (driver !== "disco" && driver !== "s3")
		problemas.push(`ARMAZENAMENTO deve ser disco ou s3 (recebido: ${driver}).`);
	else if (driver === "disco" && env.VERCEL)
		problemas.push(
			"Na Vercel o disco não guarda arquivos: configure ARMAZENAMENTO=s3 e as variáveis S3_*.",
		);
	if (driver === "s3") {
		const faltando = VARIAVEIS_S3.filter((nome) => !env[nome]?.trim());
		if (faltando.length) problemas.push(`ARMAZENAMENTO=s3 precisa de ${faltando.join(", ")}.`);
	}
	const prefixo = env.ARMAZENAMENTO_PREFIXO?.trim();
	if (prefixo && !CHAVE.test(prefixo))
		problemas.push(
			`ARMAZENAMENTO_PREFIXO inválido (${prefixo}): use segmentos minúsculos separados por /, como staging ou preview/feat-x.`,
		);
	const limite = env.ARMAZENAMENTO_LIMITE?.trim();
	if (limite && !(/^\d+$/.test(limite) && Number(limite) > 0))
		problemas.push(
			`ARMAZENAMENTO_LIMITE deve ser um número de bytes maior que zero (recebido: ${limite}).`,
		);
	return problemas;
}

/**
 * Problemas do ambiente que impedem a API de iniciar com segurança. O segredo dos tokens e o
 * formato de `TRUST_PROXY` valem sempre; com `NODE_ENV=production` também o banco, o endereço
 * do painel, o CORS e a confiança no proxy.
 *
 * @param env - Variáveis de ambiente.
 *
 * @returns Mensagens em pt-BR, uma por problema; vazia quando tudo está certo.
 */
export function problemasDeConfiguracao(env: Ambiente): string[] {
	const problemas: string[] = [];
	if (Buffer.byteLength(env.JWT_SECRET ?? "") < 32)
		problemas.push("Configure JWT_SECRET com pelo menos 32 bytes.");
	const proxy = lerProxy(env.TRUST_PROXY);
	if ("erro" in proxy) problemas.push(proxy.erro);
	problemas.push(...problemasDeArmazenamento(env));
	if (env.NODE_ENV !== "production") return problemas;

	const faltando = ["DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME"].filter(
		(nome) => !env[nome]?.trim(),
	);
	if (!env.DATABASE_URL?.trim() && faltando.length > 0)
		problemas.push(
			`Configure DATABASE_URL ou DB_HOST, DB_USER, DB_PASSWORD e DB_NAME (faltando: ${faltando.join(", ")}).`,
		);
	if (!https(env.WEB_APP_URL))
		problemas.push(
			"WEB_APP_URL deve ser o endereço HTTPS do painel (ex.: https://crm.garciaimoveis.com.br).",
		);
	const cors = lista(env.CORS_ORIGINS);
	if (
		cors.length === 0 ||
		!cors.every((origem) => https(origem) && new URL(origem).origin === origem)
	)
		problemas.push(
			"Configure CORS_ORIGINS com as origens HTTPS autorizadas, separadas por vírgula.",
		);
	if ("valor" in proxy && proxy.valor === false)
		problemas.push(
			"Configure TRUST_PROXY com os saltos ou endereços dos proxies à frente da API (ex.: 1).",
		);
	return problemas;
}
