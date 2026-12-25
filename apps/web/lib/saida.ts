import { useEffect } from "react";

const AVISO = "Sair sem salvar? O que você preencheu será perdido.";

/** Formulários abertos com alterações por salvar. */
const alterados = new Set<symbol>();

/**
 * Pergunta antes de sair quando há um formulário alterado na tela.
 *
 * @returns Verdadeiro quando se pode sair.
 */
export function podeSair(): boolean {
	return alterados.size === 0 || window.confirm(AVISO);
}

/**
 * Pergunta antes de fechar um formulário da página, como em Cancelar.
 *
 * @param alterado - Se ele tem alterações por salvar.
 *
 * @returns Verdadeiro quando se pode fechá-lo.
 */
export function podeDescartar(alterado: boolean): boolean {
	return !alterado || window.confirm(AVISO);
}

/**
 * Impede a saída por um link quando a pessoa prefere continuar. Abrir em outra aba não sai.
 *
 * @param evento - Clique em qualquer ponto da página.
 */
function aoClicar(evento: MouseEvent) {
	if (evento.button !== 0 || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey)
		return;
	const link = evento.target instanceof Element ? evento.target.closest("a[href]") : null;
	if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.download) return;
	const destino = new URL(link.href);
	if (!destino.protocol.startsWith("http")) return;
	if (destino.pathname === location.pathname && destino.search === location.search) return;
	if (podeSair()) return;
	evento.preventDefault();
	evento.stopImmediatePropagation();
}

/**
 * Impede o voltar e o avançar do navegador (API de navegação, `navigate`).
 *
 * @param evento - Navegação que vai começar.
 */
function aoNavegar(evento: Event) {
	if (!("navigationType" in evento) || evento.navigationType !== "traverse") return;
	if (evento.cancelable && !podeSair()) evento.preventDefault();
}

/**
 * Pede a confirmação do próprio navegador ao recarregar ou fechar a página.
 *
 * @param evento - Aviso de que a página vai fechar.
 */
function aoFechar(evento: BeforeUnloadEvent) {
	evento.preventDefault();
}

/**
 * Pergunta antes de sair da página enquanto o formulário tiver alterações por salvar: links,
 * voltar do navegador, recarregar e fechar. Nada é guardado no navegador.
 *
 * @param alterado - Se há alterações por salvar.
 */
export function useAvisoDeSaida(alterado: boolean) {
	useEffect(() => {
		if (!alterado) return;
		const formulario = Symbol("formulario");
		const navegacao: unknown = "navigation" in window ? window.navigation : undefined;
		const historico = navegacao instanceof EventTarget ? navegacao : undefined;
		alterados.add(formulario);
		// Na captura, antes de o link do Next começar a navegar.
		document.addEventListener("click", aoClicar, true);
		historico?.addEventListener("navigate", aoNavegar);
		window.addEventListener("beforeunload", aoFechar);
		return () => {
			alterados.delete(formulario);
			if (alterados.size) return;
			document.removeEventListener("click", aoClicar, true);
			historico?.removeEventListener("navigate", aoNavegar);
			window.removeEventListener("beforeunload", aoFechar);
		};
	}, [alterado]);
}
