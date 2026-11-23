import assert from "node:assert/strict";

import { test } from "vitest";

import { extensaoImagem, LIMITE_FOTO, nomeValido } from "../../src/armazenamento/arquivosLocais";

test("upload bloqueia caminhos, conteúdo HTML e tipos divergentes", () => {
	const png = Buffer.from(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=",
		"base64",
	);
	assert.equal(extensaoImagem(png, "image/png"), "png");
	assert.equal(extensaoImagem(png, "image/jpeg"), null);
	assert.equal(extensaoImagem(Buffer.from("<script>alert(1)</script>"), "image/png"), null);
	assert.equal(extensaoImagem(Buffer.alloc(LIMITE_FOTO + 1), "image/png"), null);
	assert.equal(nomeValido("../.env"), false);
	assert.equal(nomeValido("C:\\config.png"), false);
	assert.equal(nomeValido("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png"), true);
});
