import assert from "node:assert/strict";

import { test } from "vitest";

import { regiaoPublica } from "../../src/imoveis/regiaoPublica";

test("região pública agrupa endereços sem revelar o ponto original", () => {
	const primeira = regiaoPublica({ latitude: -7.1132, longitude: -34.8532 }),
		segunda = regiaoPublica({ latitude: -7.1156, longitude: -34.8545 });
	assert.deepEqual(primeira, segunda);
	assert.ok(primeira);
	assert.notEqual(primeira.lat, -7.1132);
	assert.notEqual(primeira.lng, -34.8532);
	assert.equal(primeira.raio, 900);
	for (const entrada of [{}, { latitude: null, longitude: 0 }, { latitude: 200, longitude: 0 }])
		assert.equal(regiaoPublica(entrada as Parameters<typeof regiaoPublica>[0]), null);
});
