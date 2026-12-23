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
 * Replaces CPFs, CNPJs, phone numbers and e-mails in a text.
 *
 * @param texto - Any text of an error report.
 *
 * @returns The text with each personal datum replaced by `[removido]`.
 */
export function limparTexto(texto: string): string {
	return PADROES_PESSOAIS.reduce((resultado, padrao) => resultado.replace(padrao, REMOVIDO), texto);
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
