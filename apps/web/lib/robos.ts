/**
 * Programas que abrem páginas sozinhos: buscadores, prévias de link em redes sociais e conversas,
 * navegadores automáticos e ferramentas de linha de comando. `cubot` é marca de celular.
 */
const ROBOS =
	/(?<!cu)bot|crawl|spider|slurp|externalhit|^whatsapp|headless|lighthouse|preview|monitor|curl|wget|python|okhttp|go-http|node/i;

/**
 * Se quem pede a página se apresenta como um programa, e não como o navegador de uma pessoa.
 *
 * @param agente - Cabeçalho `User-Agent`.
 *
 * @returns `true` quando o acesso não deve contar; sem identificação também não conta.
 */
export const ehRobo = (agente: string | null): boolean => !agente || ROBOS.test(agente);
