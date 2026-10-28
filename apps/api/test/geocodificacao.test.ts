import assert from "node:assert/strict";

import express from "express";
import { test, vi } from "vitest";

import { localizar } from "../src/controllers/geocodificacaoController";

import { comServidor } from "./support/servidorExpress";

test("Geocoding v4: valida entrada, precisão, erros e limite sem expor chave", async () => {
	const chaveAnterior = process.env.GOOGLE_GEOCODING_API_KEY;
	process.env.GOOGLE_GEOCODING_API_KEY = "teste";
	let chamadas = 0;
	const resultado = {
		types: ["street_address"],
		granularity: "ROOFTOP",
		location: { latitude: -7.1, longitude: -34.8 },
	};
	let dados = { results: [resultado] },
		status = 200;
	const app = express();
	app.use(express.json());
	app.post(
		"/geocodificacao",
		(req, _res, next) => {
			req.usuario = {
				id: req.get("x-usuario") ?? "teste-geo",
				nome: "Teste",
				email: "teste@teste.example",
				perfil: "corretor",
			};
			next();
		},
		localizar,
	);
	await comServidor(app, async (base) => {
		const fetchOriginal = globalThis.fetch;
		// Só a consulta ao Google é simulada; as chamadas ao servidor de teste seguem reais.
		const espiao = vi.spyOn(globalThis, "fetch").mockImplementation(async (entrada, opcoes) => {
			const url = entrada instanceof globalThis.Request ? entrada.url : String(entrada);
			if (url.startsWith(base)) return fetchOriginal(entrada, opcoes);
			chamadas++;
			assert.ok(url.startsWith("https://geocode.googleapis.com/v4/geocode/address/"));
			assert.equal(new Headers(opcoes?.headers).get("X-Goog-Api-Key"), "teste");
			return Response.json(dados, { status });
		});
		const run = async (
			endereco = "Rua de Teste, 100, João Pessoa, PB, Brasil",
			id = "teste-geo",
		) => {
			const resposta = await fetch(`${base}/geocodificacao`, {
				method: "POST",
				headers: { "content-type": "application/json", "x-usuario": id },
				body: JSON.stringify({ endereco }),
			});
			return { status: resposta.status, dados: (await resposta.json()) as { dados: unknown } };
		};
		try {
			assert.equal((await run("")).status, 400);
			assert.equal(chamadas, 0);
			assert.deepEqual((await run()).dados.dados, {
				ponto: { lat: -7.1, lng: -34.8 },
				aproximado: false,
				endereco: { logradouro: "", numero: "", bairro: "", cidade: "", estado: "", cep: "" },
			});
			dados = { results: [{ ...resultado, types: ["locality"] }] };
			assert.equal((await run()).status, 422);
			dados = { results: [resultado, resultado] };
			assert.equal((await run()).status, 422);
			status = 403;
			assert.equal((await run()).status, 502);
			status = 200;
			dados = { results: [resultado] };
			for (let tentativa = 0; tentativa < 16; tentativa++) await run();
			assert.equal((await run()).status, 429);
		} finally {
			espiao.mockRestore();
			if (chaveAnterior === undefined) delete process.env.GOOGLE_GEOCODING_API_KEY;
			else process.env.GOOGLE_GEOCODING_API_KEY = chaveAnterior;
		}
	});
});
