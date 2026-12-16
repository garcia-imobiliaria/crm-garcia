import net from "node:net";

import { afterEach, describe, expect, test } from "vitest";

import { encaminharTcp } from "./support/encaminhadorTcp";

const fechar: (() => Promise<void>)[] = [];
afterEach(async () => {
	for (const encerrar of fechar.splice(0)) await encerrar();
});

/**
 * Sobe um servidor que responde `eco:` seguido do que recebe.
 *
 * @returns A porta do servidor.
 */
async function servidorDeEco(): Promise<number> {
	const servidor = net.createServer((socket) =>
		socket.on("data", (dados) => socket.write(`eco:${String(dados)}`)),
	);
	await new Promise<void>((resolve) => servidor.listen(0, "127.0.0.1", resolve));
	fechar.push(() => new Promise((resolve) => servidor.close(() => resolve())));
	return (servidor.address() as net.AddressInfo).port;
}

/**
 * Envia um texto à porta local e espera a primeira resposta.
 *
 * @param porta - Porta em 127.0.0.1.
 * @param texto - O que enviar.
 * @returns A resposta.
 */
async function conversar(porta: number, texto: string): Promise<string> {
	const socket = net.connect(porta, "127.0.0.1");
	const resposta = new Promise<string>((resolve, reject) => {
		socket.once("data", (dados) => resolve(String(dados)));
		socket.once("error", reject);
	});
	socket.write(texto);
	try {
		return await resposta;
	} finally {
		socket.destroy();
	}
}

describe("encaminharTcp", () => {
	test("abre uma porta em 127.0.0.1 que repassa os dois sentidos ao destino", async () => {
		const destino = await servidorDeEco();
		const encaminhador = await encaminharTcp({ host: "127.0.0.1", port: destino });
		fechar.push(encaminhador.fechar);
		expect(encaminhador.porta).not.toBe(destino);
		expect(await conversar(encaminhador.porta, "oi")).toBe("eco:oi");
	});

	test("derruba a conexão de entrada quando o destino recusa", async () => {
		const livre = await servidorDeEco();
		await fechar.pop()?.();
		const encaminhador = await encaminharTcp({ host: "127.0.0.1", port: livre });
		fechar.push(encaminhador.fechar);
		const socket = net.connect(encaminhador.porta, "127.0.0.1");
		await new Promise<void>((resolve) => socket.once("close", () => resolve()));
		expect(socket.destroyed).toBe(true);
	});
});
