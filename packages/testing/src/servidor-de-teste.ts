// Servidor de teste de um worker do Playwright: `apps/api/test/support/servidor-e2e.ts` roda no
// Bun, e os workers do Playwright rodam no Node, então cada worker inicia o seu como processo
// filho, com porta, banco e dados próprios. Só usa APIs do Node.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

/** Porta do painel do primeiro worker; os seguintes usam as próximas. */
export const PORTA_BASE_E2E = 3201;

/** Linha que `servidor-e2e.ts` escreve quando o ambiente está pronto, com a URL do painel. */
const PRONTO = /Ambiente de teste pronto em (\S+)/;

/** Linha com a URL da API, escrita antes da linha de pronto. */
const API = /API de teste em (\S+)/;

/** Tempo para o processo sair depois do SIGTERM antes de ser morto. */
const PRAZO_ENCERRAR_MS = 20_000;

/** Um servidor de teste no ar. */
export interface ServidorDeTeste {
	/** URL do painel, como `http://localhost:3201`. */
	base: string;

	/** URL da API, só para os testes segurarem respostas dela; ausente se o servidor não a informou. */
	api: string | undefined;

	/**
	 * Encerra o processo (SIGTERM; SIGKILL se não sair a tempo).
	 *
	 * @returns O código de saída, ou `null` quando saiu por sinal.
	 */
	encerrar: () => Promise<number | null>;
}

/** Como iniciar o servidor. */
export interface OpcoesServidorDeTeste {
	/** Programa e argumentos. */
	comando: string[];

	/** Pasta de trabalho do processo. */
	cwd?: string;

	/** Variáveis somadas às do processo atual. */
	env?: Record<string, string>;

	/** Tempo máximo até a linha de pronto. */
	prazoMs: number;

	/** Prefixo das linhas do servidor repassadas ao terminal; sem ele, a saída é descartada. */
	prefixo?: string;
}

/**
 * Porta do painel de um worker.
 *
 * @param indice - `workerIndex` do Playwright (cresce quando um worker é trocado após uma falha,
 * então um worker novo nunca disputa a porta de um que ainda está saindo).
 * @param base - Porta do primeiro worker.
 *
 * @returns A porta.
 */
export function portaDoWorker(indice: number, base = PORTA_BASE_E2E): number {
	return base + indice;
}

/**
 * Inicia o servidor de teste e espera a linha de pronto.
 *
 * @param opcoes - Comando, ambiente e prazo.
 *
 * @returns A URL do painel e como encerrar.
 *
 * @throws {Error} Quando o processo termina antes de ficar pronto ou o prazo acaba (o processo é
 * encerrado nesse caso).
 */
export async function subirServidorDeTeste(
	opcoes: OpcoesServidorDeTeste,
): Promise<ServidorDeTeste> {
	const [programa = "", ...argumentos] = opcoes.comando;
	const filho = spawn(programa, argumentos, {
		cwd: opcoes.cwd,
		env: { ...process.env, ...opcoes.env },
		stdio: ["ignore", "pipe", "pipe"],
	});
	const saida = new Promise<number | null>((resolve) => {
		filho.once("exit", (codigo) => {
			resolve(codigo);
		});
	});
	// Um worker que cai sem desmontar as fixtures não deixa o servidor órfão.
	const matarAoSair = () => filho.kill("SIGKILL");
	process.once("exit", matarAoSair);

	const repassar = (texto: string, destino: NodeJS.WriteStream) => {
		if (opcoes.prefixo !== undefined) destino.write(`${opcoes.prefixo} ${texto}\n`);
	};
	createInterface({ input: filho.stderr }).on("line", (linha) => {
		repassar(linha, process.stderr);
	});
	const linhas = createInterface({ input: filho.stdout });

	const encerrar = async (): Promise<number | null> => {
		process.off("exit", matarAoSair);
		if (filho.exitCode === null && filho.signalCode === null) {
			filho.kill("SIGTERM");
			const prazo = setTimeout(() => filho.kill("SIGKILL"), PRAZO_ENCERRAR_MS);
			try {
				return await saida;
			} finally {
				clearTimeout(prazo);
			}
		}
		return saida;
	};

	let api: string | undefined;
	const pronto = new Promise<string>((resolve, reject) => {
		const prazo = setTimeout(() => {
			reject(new Error(`O servidor de teste não ficou pronto em ${String(opcoes.prazoMs)} ms.`));
		}, opcoes.prazoMs);
		linhas.on("line", (linha) => {
			repassar(linha, process.stdout);
			api ??= API.exec(linha)?.[1];
			const [, url] = PRONTO.exec(linha) ?? [];
			if (url) {
				clearTimeout(prazo);
				resolve(url);
			}
		});
		filho.once("exit", (codigo) => {
			clearTimeout(prazo);
			reject(
				new Error(`O servidor de teste terminou com ${String(codigo)} antes de ficar pronto.`),
			);
		});
	});
	let base: string;
	try {
		base = await pronto;
	} catch (erro) {
		await encerrar();
		throw erro;
	}
	return { base, api, encerrar };
}
