/**
 * Whether the content of the info window contains one of the targets of an event. Text content
 * (a string) has no node to contain anything, so every event counts as outside it.
 *
 * @param conteudo - Current content of the info window (`InfoWindow.getContent()`).
 * @param caminho - Targets the event went through (`Event.composedPath()`).
 *
 * @returns True when the event happened inside the content.
 */
function dentroDoConteudo(conteudo: unknown, caminho: readonly EventTarget[]): boolean {
	if (typeof conteudo !== "object" || conteudo === null || !("contains" in conteudo)) return false;
	const contains: unknown = conteudo.contains;
	if (typeof contains !== "function") return false;
	return caminho.some((alvo) => Reflect.apply(contains, conteudo, [alvo]) === true);
}

/**
 * Closes the map's info window when the user presses the pointer outside it or hits Escape.
 * The pointer listener runs in the capture phase, before Google Maps handles the event, so a
 * click on the map itself or on its controls also closes the window.
 *
 * @param documento - Where to listen (the page's `document`).
 * @param conteudo - Returns the content of the open info window, if any.
 * @param fechar - Closes the info window.
 *
 * @returns A function that removes the listeners.
 */
export function fecharAoInteragirFora(
	documento: EventTarget,
	conteudo: () => unknown,
	fechar: () => void,
): () => void {
	const fora = (evento: Event) => {
		if (!dentroDoConteudo(conteudo(), evento.composedPath())) fechar();
	};
	const escape = (evento: Event) => {
		if ("key" in evento && evento.key === "Escape") fechar();
	};
	documento.addEventListener("pointerdown", fora, true);
	documento.addEventListener("keydown", escape);
	return () => {
		documento.removeEventListener("pointerdown", fora, true);
		documento.removeEventListener("keydown", escape);
	};
}
