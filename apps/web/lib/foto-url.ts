// Somente o formato de CDN efetivamente encontrado na importação.
// URLs assinadas, outros hosts e uploads locais permanecem intactos.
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
