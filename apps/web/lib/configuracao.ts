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

/** Browser features the system never uses. Sharing and the clipboard are left out on purpose. */
const RECURSOS_DESLIGADOS = ["camera", "geolocation", "microphone", "payment", "usb"];

/**
 * Where the pages may load things from. The Google part is the list its documentation gives for
 * the Maps JavaScript API. Next's inline scripts carry no nonce, because a nonce would make every
 * page render on request: that is why `'unsafe-inline'` is there.
 *
 * @param env - Environment variables; `NEXT_PUBLIC_SENTRY_DSN` allows its own server.
 * @param moldura - Who may show the page inside a frame.
 *
 * @returns The value of the policy header.
 */
function politicaDeConteudo(env: Ambiente, moldura: "'none'" | "'self'"): string {
	const google = [
		"https://*.googleapis.com",
		"https://*.gstatic.com",
		"https://*.google.com",
		"https://*.googleusercontent.com",
	];
	const sentry = urlHttp(env.NEXT_PUBLIC_SENTRY_DSN)?.origin;
	const diretivas: Record<string, string[]> = {
		"default-src": ["'self'"],
		"base-uri": ["'self'"],
		"object-src": ["'none'"],
		"form-action": ["'self'"],
		"script-src": [
			"'self'",
			"'unsafe-inline'",
			"'unsafe-eval'",
			"blob:",
			...google,
			"https://*.ggpht.com",
		],
		"style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
		"font-src": ["'self'", "https://fonts.gstatic.com"],
		"img-src": ["'self'", "data:", "blob:", ...google, "https://*.ggpht.com"],
		"connect-src": [
			"'self'",
			"data:",
			"blob:",
			...google,
			"https://viacep.com.br",
			...(sentry ? [sentry] : []),
		],
		"frame-src": ["https://*.google.com"],
		"worker-src": ["'self'", "blob:"],
		"frame-ancestors": [moldura],
	};
	return Object.entries(diretivas)
		.map(([nome, origens]) => [nome, ...origens].join(" "))
		.join("; ");
}

/** Every page. `/api` and `/flags` answer with files and data, under stricter policies of their own. */
const PAGINAS = "/((?!api/|flags/).*)";

/**
 * Security headers of every page. No other site may show the panel inside a frame, where a click
 * could be tricked; the public site may only frame itself. What the policy blocks shows in the
 * browser console and is sent nowhere, because the address of a page can carry the name someone
 * searched for.
 *
 * @param env - Environment variables.
 *
 * @returns The rules; for the same header the last one that matches wins, so the site comes last.
 */
export function cabecalhosDeSeguranca(env: Ambiente): RegraCabecalho[] {
	return [
		{
			source: PAGINAS,
			headers: [
				{ key: "Content-Security-Policy", value: politicaDeConteudo(env, "'none'") },
				{
					key: "Permissions-Policy",
					value: RECURSOS_DESLIGADOS.map((recurso) => `${recurso}=()`).join(", "),
				},
			],
		},
		{
			source: "/site/:path*",
			headers: [{ key: "Content-Security-Policy", value: politicaDeConteudo(env, "'self'") }],
		},
	];
}
