import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import { cabecalhos } from "@crm/domain/src/armazenamento/servico";

import type { Response } from "express";

import type { CacheObjeto } from "@crm/domain/src/armazenamento/servico";

/**
 * Partes de um fluxo web, lidas com `getReader()`: a compilação da Vercel recusa `for await`
 * sobre um fluxo web. Cancela a leitura se quem consome parar antes do fim.
 *
 * @param corpo - Fluxo dos bytes.
 *
 * @yields {Uint8Array} Cada parte lida.
 */
async function* partes(corpo: ReadableStream<Uint8Array>) {
	const leitor = corpo.getReader();
	let terminou = false;
	try {
		for (;;) {
			const leitura = await leitor.read();
			if (leitura.done) {
				terminou = true;
				return;
			}
			yield leitura.value;
		}
	} finally {
		if (!terminou) await leitor.cancel();
	}
}

/**
 * Responde com um objeto do armazenamento, em fluxo. `pipeline` respeita a contrapressão e
 * encerra a leitura se o cliente desconectar.
 *
 * @param res - Resposta HTTP.
 * @param objeto - Tipo, tamanho e fluxo dos bytes.
 * @param objeto.tipo - Tipo MIME.
 * @param objeto.tamanho - Tamanho em bytes.
 * @param objeto.corpo - Fluxo dos bytes.
 * @param cache - Política de cache.
 */
export async function enviarObjeto(
	res: Response,
	objeto: { tipo: string; tamanho: number; corpo: ReadableStream<Uint8Array> },
	cache: CacheObjeto,
) {
	res.set(cabecalhos(objeto, cache));
	await pipeline(Readable.from(partes(objeto.corpo)), res);
}
