import type { Ambiente } from "./configuracao";

/** What replaces personal data in an error report. */
const REMOVIDO = "[removido]";

/**
 * Personal data that may appear in error messages, URLs or breadcrumbs, most specific first so a
 * CNPJ is not read as a CPF plus digits. The look-arounds keep the patterns off digit runs inside
 * ids (UUIDs, versions, dates).
 */
const PADROES_PESSOAIS: RegExp[] = [
	/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
	/(?<![\w./-])\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}(?![\w/-])/g,
	/(?<![\w./-])\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?![\w/-])/g,
	/(?<![\w./-])(?:\+?55[\s-]?)?(?:\(?\d{2}\)?[\s-]?)?9?\d{4}-?\d{4}(?![\w/-])/g,
];

/**
 * Secrets and names that addresses and clicked elements carry: the token of a link de ficha (43
 * characters in the path), the token of a password reset, and the labels Sentry puts in the
 * selector of an element (`button[aria-label="Remover Maria"]`).
 */
const PADROES_DE_SEGREDO: RegExp[] = [
	/(?<=\/)[\w-]{43}(?![\w-])/g,
	/(?<=\btoken=)[^&\s"]+/gi,
	/(?<=\[(?:aria-label|title|alt)=")[^"]*/g,
];

/** Query string or fragment after a path; a search may hold a name. */
const BUSCA_DO_ENDERECO = /(\/[^\s?#]*)[?#]\S*/g;

/** Span attributes never sent: who made the request, its headers, body and query string. */
const ATRIBUTOS_REMOVIDOS =
	/^(?:user|client|http\.request\.(?:header|body)|http\.response\.header|http\.query|url\.query|url\.fragment)(?:\.|$)/;

/** Request fields that carry what the person typed or their session; never sent. */
const CAMPOS_DA_REQUISICAO_REMOVIDOS = new Set(["cookies", "data"]);

/** Request headers kept in a report; every other one may hold the session or an address. */
const CABECALHOS_PERMITIDOS = new Set(["user-agent", "referer", "content-type", "accept-language"]);

/** Sentry options for this build, or `null` when this build must not report. */
export interface OpcoesDeRelato {
	dsn: string;
	release: string;
	environment: "producao";
}

/**
 * Decides whether this build reports errors to Sentry. Only the production deploy embeds
 * `NEXT_PUBLIC_SENTRY_DSN`; Vercel deployments (previews and staging) never report.
 *
 * @param env - Build environment. Pass each `process.env.NEXT_PUBLIC_*` read literally, so Next
 *   inlines it in the browser bundle.
 *
 * @returns The options for `Sentry.init`, or `null` when nothing is reported.
 */
export function opcoesDeRelato(env: Ambiente): OpcoesDeRelato | null {
	const dsn = env.NEXT_PUBLIC_SENTRY_DSN?.trim();
	if (!dsn || env.VERCEL === "1") return null;
	return { dsn, release: env.CRM_VERSAO ?? "", environment: "producao" };
}

/**
 * Replaces CPFs, CNPJs, phone numbers, e-mails, link tokens and element labels in a text.
 *
 * @param texto - Any text of an error report.
 *
 * @returns The text with each personal datum replaced by `[removido]`.
 */
export function limparTexto(texto: string): string {
	return [...PADROES_DE_SEGREDO, ...PADROES_PESSOAIS].reduce(
		(resultado, padrao) => resultado.replace(padrao, REMOVIDO),
		texto,
	);
}

/**
 * Copies a JSON-like value, cleaning every string in it.
 *
 * @param valor - Any part of an event.
 *
 * @returns The cleaned copy.
 */
function limparValor(valor: unknown): unknown {
	if (typeof valor === "string") return limparTexto(valor);
	if (Array.isArray(valor)) return valor.map(limparValor);
	if (valor !== null && typeof valor === "object")
		return Object.fromEntries(
			Object.entries(valor).map(([chave, item]) => [chave, limparValor(item)]),
		);
	return valor;
}

/**
 * Removes personal data from a Sentry event before it leaves the server or the browser: drops
 * the user, cookies, request bodies and headers other than a few harmless ones, and cleans every
 * remaining text. Used as `beforeSend` and `beforeBreadcrumb`.
 *
 * @param evento - Event (or breadcrumb) as Sentry built it.
 *
 * @returns A cleaned copy; the original is left as it was.
 */
export function limparEvento<Evento extends object>(evento: Evento): Evento {
	const limpo = limparValor(evento) as Record<string, unknown>;
	delete limpo.user;
	const requisicao = limpo.request;
	if (requisicao !== null && typeof requisicao === "object") {
		const campos: Record<string, unknown> = Object.fromEntries(
			Object.entries(requisicao as Record<string, unknown>).filter(
				([campo]) => !CAMPOS_DA_REQUISICAO_REMOVIDOS.has(campo),
			),
		);
		if (campos.headers !== null && typeof campos.headers === "object")
			campos.headers = Object.fromEntries(
				Object.entries(campos.headers).filter(([nome]) =>
					CABECALHOS_PERMITIDOS.has(nome.toLowerCase()),
				),
			);
		limpo.request = campos;
	}
	return limpo as Evento;
}

/** The parts of a Sentry span that may hold personal data. */
interface SpanLimpavel {
	name: string;
	attributes: Record<string, unknown>;
}

/**
 * Removes personal data from a span of a performance trace before it is sent: drops the
 * attributes about the person and the request contents, the query string and fragment of every
 * address, and cleans the remaining texts. Used as `beforeSendSpan`.
 *
 * @param span - Span as Sentry built it.
 *
 * @returns A cleaned copy with the same ids and times.
 */
export function limparSpan<Span extends SpanLimpavel>(span: Span): Span {
	const semBusca = (valor: unknown): unknown => {
		if (typeof valor === "string") return limparTexto(valor.replaceAll(BUSCA_DO_ENDERECO, "$1"));
		return Array.isArray(valor) ? valor.map(semBusca) : limparValor(valor);
	};
	return {
		...span,
		name: limparTexto(span.name.replaceAll(BUSCA_DO_ENDERECO, "$1")),
		attributes: Object.fromEntries(
			Object.entries(span.attributes)
				.filter(([nome]) => !ATRIBUTOS_REMOVIDOS.test(nome))
				.map(([nome, valor]) => [nome, semBusca(valor)]),
		),
	};
}
