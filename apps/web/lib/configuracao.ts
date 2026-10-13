/** Environment variables, as in `process.env`. */
export type Ambiente = Readonly<Partial<Record<string, string>>>;

/**
 * Reads an absolute HTTP or HTTPS URL.
 *
 * @param texto - Text to parse.
 *
 * @returns The URL, or `null` when the text is not an HTTP(S) URL.
 */
function urlHttp(texto: string | undefined): URL | null {
	const url = URL.parse(texto?.trim() ?? "");
	return url && ["http:", "https:"].includes(url.protocol) ? url : null;
}

/**
 * Problems that keep the panel from starting safely. Outside production the local defaults
 * apply (API at `http://localhost:3000`, origin taken from the request).
 *
 * @param env - Environment variables.
 *
 * @returns One pt-BR message per problem; empty when the configuration is fine.
 */
export function problemasDoPainel(env: Ambiente): string[] {
	if (env.NODE_ENV !== "production") return [];
	const problemas: string[] = [];
	if (!urlHttp(env.API_URL))
		problemas.push("Configure API_URL com o endereço interno da API (ex.: http://api:3000).");
	// The CSRF check compares the Origin header with this value character by character.
	const origem = urlHttp(env.APP_ORIGIN)?.origin;
	if (origem === undefined || origem !== env.APP_ORIGIN)
		problemas.push(
			"Configure APP_ORIGIN com a origem pública exata do painel (ex.: https://crm.garciaimoveis.com.br).",
		);
	return problemas;
}
