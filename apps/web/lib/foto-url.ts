/**
 * Large version of an imported photo. Only the CDN format found in the import is changed; signed URLs, other hosts and local uploads are kept.
 *
 * @param url - Photo URL.
 *
 * @returns The URL of the large version, or the original URL.
 */
export function fotoAmpliada(url: string) {
	try {
		const u = new URL(url);
		if (
			u.protocol === "https:" &&
			/^lh[1-6]\.googleusercontent\.com$/.test(u.hostname) &&
			!u.search &&
			!u.hash &&
			!u.username &&
			!u.password &&
			/^\/[A-Za-z0-9_-]+$/.test(u.pathname)
		)
			return `${url}=s1600`;
	} catch {}
	return url;
}
