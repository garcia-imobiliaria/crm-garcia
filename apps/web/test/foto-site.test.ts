import assert from "node:assert/strict";

import { test } from "vitest";

import { enderecoDaFoto, LARGURAS_FOTO } from "../lib/foto-site";
import { MemoriaDeFotos } from "../lib/memoria-de-fotos";

test("the address asks for the smallest width that covers the screen's", () => {
	assert.equal(enderecoDaFoto({ src: "/site/fotos/abc", width: 640 }), "/site/fotos/abc?w=640");
	assert.equal(enderecoDaFoto({ src: "/site/fotos/abc", width: 641 }), "/site/fotos/abc?w=828");
	const maior = Math.max(...LARGURAS_FOTO);
	assert.equal(
		enderecoDaFoto({ src: "/site/fotos/abc", width: 3840 }),
		`/site/fotos/abc?w=${String(maior)}`,
	);
});

test("a photo from another host is left alone", () => {
	const externa = "https://exemplo.com/foto.jpg";
	assert.equal(enderecoDaFoto({ src: externa, width: 640 }), externa);
});

test("the memory forgets the photo unused for longest when it is full", () => {
	const memoria = new MemoriaDeFotos(10);
	const foto = (tamanho: number) => new Uint8Array(tamanho);
	memoria.guardar("primeira", foto(4));
	memoria.guardar("segunda", foto(4));
	assert.equal(memoria.ler("primeira")?.length, 4);
	memoria.guardar("terceira", foto(4));
	assert.equal(memoria.ler("segunda"), undefined);
	assert.equal(memoria.ler("primeira")?.length, 4);
	assert.equal(memoria.ler("terceira")?.length, 4);
});

test("a photo larger than the whole memory is not kept, and pushes nothing out", () => {
	const memoria = new MemoriaDeFotos(10);
	memoria.guardar("pequena", new Uint8Array(4));
	memoria.guardar("enorme", new Uint8Array(11));
	assert.equal(memoria.ler("enorme"), undefined);
	assert.equal(memoria.ler("pequena")?.length, 4);
});

test("keeping the same photo again counts its size once", () => {
	const memoria = new MemoriaDeFotos(10);
	for (let vez = 0; vez < 5; vez++) memoria.guardar("mesma", new Uint8Array(4));
	memoria.guardar("outra", new Uint8Array(6));
	assert.equal(memoria.ler("mesma")?.length, 4);
	assert.equal(memoria.ler("outra")?.length, 6);
});
