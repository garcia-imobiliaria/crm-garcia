import { expect, test } from "vitest";

import { fecharAoInteragirFora } from "../lib/janela-mapa";

/**
 * Pointer event whose propagation path is the given list, as the browser reports it.
 *
 * @param caminho - Targets from the innermost element outwards.
 *
 * @returns The event.
 */
function toque(caminho: EventTarget[]): Event {
	const evento = new Event("pointerdown");
	Object.defineProperty(evento, "composedPath", { value: () => caminho });
	return evento;
}

/**
 * Keyboard event with the given key.
 *
 * @param key - Key name, as in `KeyboardEvent.key`.
 *
 * @returns The event.
 */
function tecla(key: string): Event {
	return Object.assign(new Event("keydown"), { key });
}

test("janela do mapa fecha ao tocar fora dela e com Escape, e ignora toques dentro", () => {
	const documento = new EventTarget();
	const dentro = new EventTarget();
	const conteudo = { contains: (alvo: unknown) => alvo === dentro };
	let fechamentos = 0;
	const parar = fecharAoInteragirFora(
		documento,
		() => conteudo,
		() => fechamentos++,
	);

	documento.dispatchEvent(toque([dentro, documento]));
	expect(fechamentos).toBe(0);
	documento.dispatchEvent(toque([new EventTarget(), documento]));
	expect(fechamentos).toBe(1);
	documento.dispatchEvent(tecla("Enter"));
	expect(fechamentos).toBe(1);
	documento.dispatchEvent(tecla("Escape"));
	expect(fechamentos).toBe(2);

	parar();
	documento.dispatchEvent(toque([new EventTarget()]));
	documento.dispatchEvent(tecla("Escape"));
	expect(fechamentos).toBe(2);
});

test("sem conteúdo de janela aberto, qualquer toque fecha", () => {
	const documento = new EventTarget();
	let fechamentos = 0;
	fecharAoInteragirFora(
		documento,
		() => undefined,
		() => fechamentos++,
	);
	documento.dispatchEvent(toque([documento]));
	expect(fechamentos).toBe(1);
});
