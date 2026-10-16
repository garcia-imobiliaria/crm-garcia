import assert from "node:assert/strict";

import { test } from "vitest";

import { localizar } from "../src/controllers/geocodificacaoController";

import type { Request, Response } from "express";

test("Geocoding v4: valida entrada, precisão, erros e limite sem expor chave", async () => {
	const antigo = global.fetch,
		key = process.env.GOOGLE_GEOCODING_API_KEY;
	process.env.GOOGLE_GEOCODING_API_KEY = "teste";
	let calls = 0;
	const result = {
		types: ["street_address"],
		granularity: "ROOFTOP",
		location: { latitude: -7.1, longitude: -34.8 },
	};
	let data = { results: [result] },
		status = 200;
	global.fetch = (async (url: string, opts: { headers: Record<string, string> }) => {
		calls++;
		assert.ok(url.startsWith("https://geocode.googleapis.com/v4/geocode/address/"));
		assert.equal(opts.headers["X-Goog-Api-Key"], "teste");
		return { ok: status === 200, status, json: async () => data };
	}) as unknown as typeof fetch;
	async function run(endereco = "Rua de Teste, 100, João Pessoa, PB, Brasil", id = "teste-geo") {
		let resposta: { status: number; dados: { dados: unknown } } | undefined;
		const res = {
			code: 0,
			status(s: number) {
				this.code = s;
				return this;
			},
			json(d: { dados: unknown }) {
				resposta = { status: this.code || 200, dados: d };
				return this;
			},
		};
		await localizar(
			{ body: { endereco }, usuario: { id } } as unknown as Request,
			res as unknown as Response,
		);
		return resposta!;
	}
	try {
		assert.equal((await run("")).status, 400);
		assert.equal(calls, 0);
		assert.deepEqual((await run()).dados.dados, {
			ponto: { lat: -7.1, lng: -34.8 },
			aproximado: false,
			endereco: { logradouro: "", numero: "", bairro: "", cidade: "", estado: "", cep: "" },
		});
		data = { results: [{ ...result, types: ["locality"] }] };
		assert.equal((await run()).status, 422);
		data = { results: [result, result] };
		assert.equal((await run()).status, 422);
		status = 403;
		assert.equal((await run()).status, 502);
		status = 200;
		data = { results: [result] };
		for (let n = 0; n < 16; n++) await run();
		assert.equal((await run()).status, 429);
	} finally {
		global.fetch = antigo;
		if (key === undefined) delete process.env.GOOGLE_GEOCODING_API_KEY;
		else process.env.GOOGLE_GEOCODING_API_KEY = key;
	}
});
