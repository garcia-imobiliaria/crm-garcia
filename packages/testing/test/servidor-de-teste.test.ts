// O servidor de teste de cada worker do Playwright, iniciado como processo filho: espera a linha
// de pronto, devolve a URL e encerra com SIGTERM. Os "servidores" aqui são scripts curtos.
import { describe, expect, test } from "vitest";

import { portaDoWorker, subirServidorDeTeste } from "../src/servidor-de-teste";

/**
 * Comando que roda um trecho de JavaScript num processo novo.
 *
 * @param codigo - O trecho.
 *
 * @returns Programa e argumentos.
 */
function script(codigo: string): string[] {
	return [process.execPath, "-e", codigo];
}

describe("portaDoWorker", () => {
	test("dá uma porta diferente a cada worker, a partir da base", () => {
		expect(portaDoWorker(0)).toBe(3201);
		expect(portaDoWorker(1)).toBe(3202);
		expect(portaDoWorker(7, 4000)).toBe(4007);
	});
});

describe("subirServidorDeTeste", () => {
	test("devolve a URL da linha de pronto e encerra o processo com SIGTERM", async () => {
		const servidor = await subirServidorDeTeste({
			comando: script(`
				console.log("Dados de exemplo criados em 5 ms");
				console.log("API de teste em http://127.0.0.1:4000");
				setTimeout(() => console.log("Ambiente de teste pronto em http://localhost:4321 (Ctrl+C encerra)."), 50);
				process.on("SIGTERM", () => { console.log("encerrado"); process.exit(0); });
				setInterval(() => {}, 1000);
			`),
			prazoMs: 5000,
		});
		expect(servidor.base).toBe("http://localhost:4321");
		expect(servidor.api).toBe("http://127.0.0.1:4000");
		const codigo = await servidor.encerrar();
		expect(codigo).toBe(0);
	});

	test("repassa as variáveis de ambiente ao processo", async () => {
		const servidor = await subirServidorDeTeste({
			comando: script(`
				console.log("Ambiente de teste pronto em http://localhost:" + process.env.E2E_PORTA + " ok");
				process.on("SIGTERM", () => process.exit(0));
				setInterval(() => {}, 1000);
			`),
			env: { E2E_PORTA: "3999" },
			prazoMs: 5000,
		});
		expect(servidor.base).toBe("http://localhost:3999");
		expect(servidor.api).toBeUndefined();
		await servidor.encerrar();
	});

	test("falha com o código de saída quando o processo termina antes de ficar pronto", async () => {
		await expect(
			subirServidorDeTeste({
				comando: script(`console.error("banco fora do ar"); process.exit(3);`),
				prazoMs: 5000,
			}),
		).rejects.toThrow(/terminou com 3 antes de ficar pronto/);
	});

	test("falha e encerra o processo quando o prazo acaba", async () => {
		await expect(
			subirServidorDeTeste({
				comando: script(`setInterval(() => {}, 1000);`),
				prazoMs: 300,
			}),
		).rejects.toThrow(/não ficou pronto em 300 ms/);
	});
});
