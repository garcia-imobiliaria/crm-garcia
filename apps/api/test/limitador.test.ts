import express from "express";
import { expect, test } from "vitest";

import criarLimitador from "../src/middlewares/limitarLogin";

import { comServidor } from "./support/servidorExpress";

test("o limitador conta por chave própria e responde a mensagem configurada", async () => {
	let tempo = 0;
	const app = express();
	app.get(
		"/links/:token",
		criarLimitador({
			max: 2,
			janela: 1000,
			agora: () => tempo,
			chave: (req) => String(req.params.token),
			mensagem: "Muitas tentativas neste link.",
		}),
		(_req, res) => res.json({ sucesso: true }),
	);
	await comServidor(app, async (base) => {
		const abrir = (token: string) => fetch(`${base}/links/${token}`);
		expect((await abrir("a")).status).toBe(200);
		expect((await abrir("a")).status).toBe(200);
		const bloqueado = await abrir("a");
		expect(bloqueado.status).toBe(429);
		expect(await bloqueado.json()).toEqual({
			sucesso: false,
			mensagem: "Muitas tentativas neste link.",
		});
		// Outra chave tem a sua própria contagem.
		expect((await abrir("b")).status).toBe(200);
		tempo = 1001;
		expect((await abrir("a")).status).toBe(200);
	});
});

test("sem chave própria o limitador conta por IP e mantém a mensagem de login", async () => {
	const app = express();
	app.post("/login", criarLimitador({ max: 1 }), (_req, res) => res.json({ sucesso: true }));
	await comServidor(app, async (base) => {
		await fetch(`${base}/login`, { method: "POST" });
		const bloqueado = await fetch(`${base}/login`, { method: "POST" });
		expect(bloqueado.status).toBe(429);
		expect(await bloqueado.json()).toEqual({
			sucesso: false,
			mensagem: "Muitas tentativas de login. Aguarde alguns minutos.",
		});
	});
});
