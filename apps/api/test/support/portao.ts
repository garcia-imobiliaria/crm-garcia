// Segura respostas da API nos testes de navegador. O painel busca as listas no servidor, onde o
// `page.route` do Playwright não alcança; aqui o próprio servidor de teste para o pedido até o
// teste mandar seguir. Fica só no código de teste: a API de produção não conhece este caminho.
import type { RequestListener, ServerResponse } from "node:http";

/** Caminho de controle: POST segura, GET espera um pedido chegar, DELETE solta. */
export const CAMINHO_PORTAO = "/__portao";

/** Um caminho seguro e quem espera por ele. */
interface Espera {
	/** Pedidos parados até agora. */
	parados: number;
	/** Resolve quando o primeiro pedido para no portão. */
	chegou: PromiseWithResolvers<undefined>;
	/** Resolve quando o teste solta; com um status, os pedidos parados recebem essa falha. */
	solto: PromiseWithResolvers<number | undefined>;
}

/** Resposta do controle do portão. */
interface Resposta {
	status: number;
	corpo?: string;
}

/**
 * Responde a um pedido sem passar pela aplicação.
 *
 * @param res - Resposta do servidor.
 * @param resposta - Código HTTP e corpo, se houver.
 */
function responder(res: ServerResponse, { status, corpo }: Resposta): void {
	res.writeHead(status).end(corpo);
}

/**
 * Põe o portão na frente de uma aplicação HTTP. `POST /__portao?caminho=/api/contatos` passa a
 * segurar os pedidos a esse caminho exato (com qualquer query string); `GET` no mesmo endereço
 * responde quando um deles chega; `DELETE` solta todos, ou responde a eles com `&status=500`, e diz
 * quantos estavam parados.
 *
 * @param aplicacao - Aplicação que atende os outros pedidos.
 * @returns A aplicação com o portão.
 */
export function comPortao(aplicacao: RequestListener): RequestListener {
	const seguros = new Map<string, Espera>();

	const controlar = async (
		metodo: string | undefined,
		busca: URLSearchParams,
	): Promise<Resposta> => {
		const caminho = busca.get("caminho") ?? "";
		if (metodo === "POST") {
			seguros.set(caminho, {
				parados: 0,
				chegou: Promise.withResolvers<undefined>(),
				solto: Promise.withResolvers<number | undefined>(),
			});
			return { status: 204 };
		}
		const espera = seguros.get(caminho);
		if (!espera) return { status: 404 };
		if (metodo === "GET") {
			await espera.chegou.promise;
			return { status: 204 };
		}
		seguros.delete(caminho);
		const status = busca.get("status");
		espera.solto.resolve(status === null ? undefined : Number(status));
		return { status: 200, corpo: String(espera.parados) };
	};

	const atender: (...pedido: Parameters<RequestListener>) => Promise<void> = async (req, res) => {
		const { pathname, searchParams } = new URL(req.url ?? "/", "http://portao");
		if (pathname === CAMINHO_PORTAO) {
			responder(res, await controlar(req.method, searchParams));
			return;
		}
		const espera = seguros.get(pathname);
		if (espera) {
			espera.parados++;
			espera.chegou.resolve(undefined);
			const falha = await espera.solto.promise;
			if (falha !== undefined) {
				responder(res, { status: falha });
				return;
			}
		}
		aplicacao(req, res);
	};
	return (req, res) => void atender(req, res);
}
