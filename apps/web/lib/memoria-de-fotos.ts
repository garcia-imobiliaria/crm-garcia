/** Fotos já reduzidas, em memória, até um limite de bytes; sai primeiro a usada há mais tempo. */
export class MemoriaDeFotos {
	/** Da usada há mais tempo para a mais recente: um `Map` mantém a ordem em que as chaves entram. */
	readonly #fotos = new Map<string, Uint8Array<ArrayBuffer>>();
	readonly #limite: number;
	#ocupado = 0;

	/**
	 * Cria a memória vazia.
	 *
	 * @param limite - Total de bytes guardados.
	 */
	constructor(limite: number) {
		this.#limite = limite;
	}

	/**
	 * Busca uma foto e a marca como a mais recente.
	 *
	 * @param chave - Id e largura da foto.
	 *
	 * @returns Os bytes, ou `undefined` se ela não está guardada.
	 */
	ler(chave: string): Uint8Array<ArrayBuffer> | undefined {
		const bytes = this.#fotos.get(chave);
		if (!bytes) return undefined;
		this.#fotos.delete(chave);
		this.#fotos.set(chave, bytes);
		return bytes;
	}

	/**
	 * Guarda uma foto e descarta as mais antigas que não cabem mais.
	 *
	 * @param chave - Id e largura da foto.
	 * @param bytes - A foto reduzida.
	 */
	guardar(chave: string, bytes: Uint8Array<ArrayBuffer>): void {
		if (bytes.length > this.#limite) return;
		this.#esquecer(chave);
		this.#fotos.set(chave, bytes);
		this.#ocupado += bytes.length;
		for (const antiga of this.#fotos.keys()) {
			if (this.#ocupado <= this.#limite) return;
			this.#esquecer(antiga);
		}
	}

	#esquecer(chave: string): void {
		this.#ocupado -= this.#fotos.get(chave)?.length ?? 0;
		this.#fotos.delete(chave);
	}
}
