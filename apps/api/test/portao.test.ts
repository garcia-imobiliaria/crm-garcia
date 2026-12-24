import http from "node:http";

import { afterEach, describe, expect, test } from "vitest";

import { CAMINHO_PORTAO, comPortao } from "./support/portao";

import type { AddressInfo } from "node:net";

const fechar: (() => Promise<void>)[] = [];
afterEach(async () => {
	for (const encerrar of fechar.splice(0)) await encerrar();
});

/**
 * Sobe um servidor com o portão que responde `ok` a tudo que chega à aplicação.
 *
 * @returns A origem do servidor e os endereços que a aplicação recebeu, em ordem.
 */
async function servidorComPortao(): Promise<{ origem: string; recebidos: string[] }> {
	const recebidos: string[] = [];
	const servidor = http.createServer(
		comPortao((req, res) => {
			recebidos.push(req.url ?? "");
			res.end("ok");
		}),
	);
	await new Promise<void>((resolve) => servidor.listen(0, "127.0.0.1", resolve));
	fechar.push(async () => {
		const fechado = new Promise<void>((resolve) => servidor.close(() => resolve()));
		servidor.closeAllConnections();
		await fechado;
	});
	return {
		origem: `http://127.0.0.1:${String((servidor.address() as AddressInfo).port)}`,
		recebidos,
	};
}

describe("comPortao", () => {
	test("sem nada seguro, os pedidos passam direto", async () => {
		const { origem, recebidos } = await servidorComPortao();
		expect(await (await fetch(`${origem}/api/contatos`)).text()).toBe("ok");
		expect(recebidos).toEqual(["/api/contatos"]);
	});

	test("segura só o caminho pedido, avisa quando ele chega e o deixa seguir", async () => {
		const { origem, recebidos } = await servidorComPortao();
		const portao = `${origem}${CAMINHO_PORTAO}?caminho=/api/contatos`;
		expect((await fetch(portao, { method: "POST" })).status).toBe(204);

		const seguro = fetch(`${origem}/api/contatos?busca=ana`);
		// O aviso só responde depois que o pedido está parado no portão.
		expect((await fetch(portao)).status).toBe(204);
		expect(await (await fetch(`${origem}/api/contatos/123`)).text()).toBe("ok");
		expect(recebidos).toEqual(["/api/contatos/123"]);

		expect(await (await fetch(portao, { method: "DELETE" })).text()).toBe("1");
		expect(await (await seguro).text()).toBe("ok");
		expect(recebidos).toEqual(["/api/contatos/123", "/api/contatos?busca=ana"]);
		expect(await (await fetch(`${origem}/api/contatos`)).text()).toBe("ok");
	});

	test("ao soltar com um status, os pedidos parados recebem a falha e os seguintes passam", async () => {
		const { origem, recebidos } = await servidorComPortao();
		const portao = `${origem}${CAMINHO_PORTAO}?caminho=/api/contatos`;
		await fetch(portao, { method: "POST" });
		const seguro = fetch(`${origem}/api/contatos`);
		await fetch(portao);
		await fetch(`${portao}&status=500`, { method: "DELETE" });
		expect((await seguro).status).toBe(500);
		expect(recebidos).toEqual([]);
		expect((await fetch(`${origem}/api/contatos`)).status).toBe(200);
	});

	test("soltar conta os pedidos parados, inclusive nenhum", async () => {
		const { origem } = await servidorComPortao();
		const portao = `${origem}${CAMINHO_PORTAO}?caminho=/api/contatos`;
		await fetch(portao, { method: "POST" });
		expect(await (await fetch(portao, { method: "DELETE" })).text()).toBe("0");
	});

	test("avisar ou soltar um caminho que não está seguro responde 404", async () => {
		const { origem } = await servidorComPortao();
		const portao = `${origem}${CAMINHO_PORTAO}?caminho=/api/contatos`;
		expect((await fetch(portao)).status).toBe(404);
		expect((await fetch(portao, { method: "DELETE" })).status).toBe(404);
	});
});
