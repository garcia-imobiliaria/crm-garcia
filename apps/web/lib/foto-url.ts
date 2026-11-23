/**
 * Large version of an imported photo. Only the CDN format found in the import is changed; signed URLs, other hosts and local uploads are kept.
 *
 * @param url - Photo URL.
 *
 * @returns The URL of the large version, or the original URL.
 */
export function fotoAmpliada(url: string) {
	try {
		const endereco = new URL(url);
		if (
			endereco.protocol === "https:" &&
			/^lh[1-6]\.googleusercontent\.com$/.test(endereco.hostname) &&
			!endereco.search &&
			!endereco.hash &&
			!endereco.username &&
			!endereco.password &&
			/^\/[A-Za-z0-9_-]+$/.test(endereco.pathname)
		)
			return `${url}=s1600`;
	} catch {
		// Not a valid URL: keep it as given.
	}
	return url;
}
