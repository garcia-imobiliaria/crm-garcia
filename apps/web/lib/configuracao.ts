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

/**
 * Headers the panel adds to every call to the API. On Vercel the API project sits behind
 * deployment protection; `API_PROTECTION_BYPASS` holds that project's automation bypass secret.
 *
 * @param env - Environment variables.
 *
 * @returns The bypass header, or no header when the secret is not set.
 */
export function cabecalhosDaApi(env: Ambiente): Record<string, string> {
	const segredo = env.API_PROTECTION_BYPASS?.trim();
	return segredo ? { "x-vercel-protection-bypass": segredo } : {};
}

/** Header rule in the shape of `headers()` in `next.config.ts`. */
interface RegraCabecalho {
	source: string;
	headers: { key: string; value: string }[];
}

/**
 * Keeps search engines out of every Vercel deployment: those hold previews and staging only,
 * never the production site.
 *
 * @param env - Environment variables (`VERCEL` is `1` in Vercel builds).
 *
 * @returns The `X-Robots-Tag` rule on Vercel; no rule elsewhere.
 */
export function cabecalhosDeIndexacao(env: Ambiente): RegraCabecalho[] {
	if (env.VERCEL !== "1") return [];
	return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
}
