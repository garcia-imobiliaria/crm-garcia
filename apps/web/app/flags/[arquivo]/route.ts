import { bandeiraSvg } from "@/lib/bandeiras";

/**
 * Serves a country flag (from country-flag-icons) for the phone picker, without a CDN or emoji.
 *
 * @param _request - Incoming request (unused).
 * @param context - Route context.
 * @param context.params - Route parameters; `arquivo` is like `BR.svg`.
 *
 * @returns The SVG, or 404.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ arquivo: string }> }) {
	const svg = bandeiraSvg((await params).arquivo);
	if (svg === null) return new Response(null, { status: 404 });
	return new Response(svg, {
		headers: {
			"Content-Type": "image/svg+xml",
			"Cache-Control": "public, max-age=604800, immutable",
			"X-Content-Type-Options": "nosniff",
			"Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
		},
	});
}
