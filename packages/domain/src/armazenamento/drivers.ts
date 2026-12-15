// Onde os bytes dos objetos ficam: uma pasta no disco (desenvolvimento e testes) ou um serviço
// compatível com S3 (R2 em staging). Só o serviço de armazenamento usa estes drivers.
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { S3Client } from "bun";

/** Operações sobre os bytes de um objeto, pela chave. */
export interface Driver {
	/** Grava os bytes na chave; falha se a chave já existe no disco. */
	gravar(chave: string, bytes: Uint8Array, tipo: string): Promise<void>;

	/** Fluxo com os bytes, ou `undefined` quando a chave não existe. */
	ler(chave: string): Promise<ReadableStream<Uint8Array> | undefined>;

	/** Apaga a chave; chave inexistente não é erro. */
	apagar(chave: string): Promise<void>;
}

/** Forma de uma chave (e de um prefixo): segmentos minúsculos separados por `/`. */
export const CHAVE = /^[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*$/;

/**
 * Confere a chave: segmentos minúsculos separados por `/`, sem `..` nem caminho absoluto.
 *
 * @param chave - Chave recebida.
 *
 * @returns A chave.
 */
function chaveValida(chave: string) {
	if (!CHAVE.test(chave)) throw new Error("Chave de objeto inválida.");
	return chave;
}

/**
 * Driver sobre uma pasta do disco; a chave vira o caminho dentro dela.
 *
 * @param raiz - Pasta dos objetos.
 *
 * @returns O driver.
 */
export function driverDisco(raiz: string): Driver {
	const caminho = (chave: string) => path.join(raiz, ...chaveValida(chave).split("/"));
	return {
		async gravar(chave, bytes) {
			const destino = caminho(chave);
			await mkdir(path.dirname(destino), { recursive: true });
			await writeFile(destino, bytes, { flag: "wx" });
		},
		async ler(chave) {
			const arquivo = Bun.file(caminho(chave));
			return (await arquivo.exists()) ? arquivo.stream() : undefined;
		},
		async apagar(chave) {
			await rm(caminho(chave), { force: true });
		},
	};
}

/**
 * Driver sobre um bucket compatível com S3.
 *
 * @param cliente - Cliente do bucket.
 *
 * @returns O driver.
 */
export function driverS3(cliente: S3Client): Driver {
	return {
		async gravar(chave, bytes, tipo) {
			await cliente.write(chaveValida(chave), bytes, { type: tipo });
		},
		async ler(chave) {
			const arquivo = cliente.file(chaveValida(chave));
			if (!(await arquivo.exists())) return undefined;
			return arquivo.stream();
		},
		async apagar(chave) {
			await cliente.delete(chaveValida(chave));
		},
	};
}

/**
 * Driver escolhido pelo ambiente: `ARMAZENAMENTO=s3` usa o bucket das variáveis `S3_*` do Bun
 * (`S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION`); o padrão
 * é a pasta `UPLOAD_DIR` (ou `uploads`).
 *
 * @returns O driver.
 */
export function driverDoAmbiente(): Driver {
	if (process.env.ARMAZENAMENTO === "s3") return driverS3(new S3Client());
	return driverDisco(path.resolve(process.env.UPLOAD_DIR || "uploads"));
}
