import assert from "node:assert/strict";

import { test } from "vitest";

import { motivoSemResposta, separarFotos } from "../lib/envio-de-fotos";

const MEGA = 1024 * 1024;
const arquivo = (name: string, type = "image/jpeg", size = MEGA) => ({ name, type, size });

test("separarFotos accepts JPEG, PNG and WebP of up to 10 MB", () => {
	const lote = [
		arquivo("a.jpg"),
		arquivo("b.png", "image/png"),
		arquivo("c.webp", "image/webp", 10 * MEGA),
	];
	assert.deepEqual(separarFotos(lote, 0), { aceitas: lote, recusadas: [] });
});

test("separarFotos refuses by type, size and emptiness, and keeps the good files", () => {
	const boa = arquivo("boa.jpg");
	const { aceitas, recusadas } = separarFotos(
		[
			arquivo("animacao.gif", "image/gif"),
			boa,
			arquivo("vazia.png", "image/png", 0),
			arquivo("enorme.jpg", "image/jpeg", 10 * MEGA + 1),
			arquivo("foto.heic", ""),
		],
		0,
	);
	assert.deepEqual(aceitas, [boa]);
	assert.deepEqual(recusadas, [
		{ nome: "animacao.gif", motivo: "formato não aceito (use JPEG, PNG ou WebP)." },
		{ nome: "vazia.png", motivo: "arquivo vazio." },
		{ nome: "enorme.jpg", motivo: "passa de 10 MB." },
		{ nome: "foto.heic", motivo: "formato não aceito (use JPEG, PNG ou WebP)." },
	]);
});

test("separarFotos sends what fits in the limit of 60 and says how many fit", () => {
	const lote = [arquivo("a.gif", "image/gif"), arquivo("b.jpg"), arquivo("c.jpg")];
	const { aceitas, recusadas } = separarFotos(lote, 59);
	assert.deepEqual(aceitas, [lote[1]]);
	assert.deepEqual(recusadas[1], {
		nome: "c.jpg",
		motivo: "não coube: o limite é de 60 fotos por imóvel e só havia espaço para 1.",
	});
});

test("separarFotos refuses everything when the gallery is full", () => {
	assert.deepEqual(separarFotos([arquivo("a.jpg")], 60), {
		aceitas: [],
		recusadas: [
			{ nome: "a.jpg", motivo: "não coube: o limite é de 60 fotos por imóvel, já alcançado." },
		],
	});
});

test("motivoSemResposta tells a timeout from a dropped connection", () => {
	assert.equal(
		motivoSemResposta(new DOMException("tempo", "TimeoutError")),
		"o envio passou de 60 segundos.",
	);
	assert.equal(
		motivoSemResposta(new TypeError("Failed to fetch")),
		"a conexão com o servidor caiu.",
	);
});
