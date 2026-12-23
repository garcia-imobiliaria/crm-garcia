/** Orphan branch that holds every capture; never merged into the code. */
export const BRANCH_DE_MIDIA = "midia";

/** A folder of captures above this many bytes is refused. */
const BYTES_MAXIMOS_PASTA = 40 * 1024 * 1024;

const PR_VALIDO = /^[1-9]\d*$/;
const FLUXO_VALIDO = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ETAPAS = ["antes", "depois"];
const ARQUIVO_DE_MIDIA = /^(?<base>.+)-(?<largura>\d+)\.(?<extensao>png|gif)$/;

/** What the person asked to publish and where. */
export interface PedidoDeDestino {
	/** Pull request number. */
	pr?: string;

	/** Name of a fluxo page in `docs/fluxos/`. */
	fluxo?: string;

	/** `antes` or `depois`, for the two captures of a PR. */
	etapa?: string;
}

/** A file about to be published. */
export interface ArquivoDeMidia {
	/** File name inside the capture folder. */
	nome: string;

	/** Size in bytes. */
	bytes: number;
}

/** Input of {@link blocoMarkdown}. */
export interface EntradaDoBloco {
	/** `dono/repositorio` on GitHub. */
	repositorio: string;

	/** Folder on the `midia` branch, as {@link destinoDaMidia} returns. */
	destino: string;

	/** File names published there. */
	arquivos: string[];
}

/**
 * Reads `dono/repositorio` from the URL of a GitHub remote.
 *
 * @param remote - Output of `git remote get-url origin`, over HTTPS or SSH.
 *
 * @returns `dono/repositorio`, without `.git`.
 *
 * @throws {Error} When the remote is not on GitHub.
 */
export function repositorioDoRemote(remote: string): string {
	const encontrado = /github\.com[:/](?<dono>[^/]+)\/(?<nome>[^/]+?)(?:\.git)?\/?$/.exec(
		remote.trim(),
	);
	const dono = encontrado?.groups?.dono;
	const nome = encontrado?.groups?.nome;
	if (dono === undefined || nome === undefined)
		throw new Error(`O remote "${remote}" não é um repositório do GitHub.`);
	return `${dono}/${nome}`;
}

/**
 * Folder of the `midia` branch a publication goes to.
 *
 * @param pedido - `--pr`, `--fluxo` and `--etapa` as typed.
 *
 * @returns `pr/<n>`, `pr/<n>/<etapa>` or `fluxos/<nome>`.
 *
 * @throws {Error} When the flags are missing, repeated, or not safe to use as a path.
 */
export function destinoDaMidia(pedido: PedidoDeDestino): string {
	if ((pedido.pr === undefined) === (pedido.fluxo === undefined))
		throw new Error("Informe exatamente um entre --pr ou --fluxo.");
	if (pedido.etapa !== undefined && !ETAPAS.includes(pedido.etapa))
		throw new Error(`--etapa deve ser ${ETAPAS.join(" ou ")}.`);
	if (pedido.pr !== undefined) {
		if (!PR_VALIDO.test(pedido.pr)) throw new Error(`--pr deve ser um número: "${pedido.pr}".`);
		return pedido.etapa === undefined ? `pr/${pedido.pr}` : `pr/${pedido.pr}/${pedido.etapa}`;
	}
	if (pedido.fluxo === undefined || !FLUXO_VALIDO.test(pedido.fluxo))
		throw new Error(`--fluxo deve ser um nome em minúsculas com hífens: "${pedido.fluxo ?? ""}".`);
	if (pedido.etapa !== undefined) throw new Error("--etapa só vale com --pr.");
	return `fluxos/${pedido.fluxo}`;
}

/**
 * Link that renders a file of the `midia` branch inline for people with access to the repository.
 *
 * @param repositorio - `dono/repositorio`.
 * @param caminho - Path of the file on the branch.
 *
 * @returns The `blob/...?raw=true` URL.
 */
export function urlDaMidia(repositorio: string, caminho: string): string {
	return `https://github.com/${repositorio}/blob/${BRANCH_DE_MIDIA}/${caminho}?raw=true`;
}

/**
 * Checks a capture folder before it is published.
 *
 * @param arquivos - Files in the folder.
 *
 * @returns One message per problem; empty when the folder can be published.
 */
export function validarArquivos(arquivos: ArquivoDeMidia[]): string[] {
	const problemas: string[] = [];
	if (arquivos.length === 0)
		problemas.push("Não há nenhum arquivo para publicar: rode `bun run midia`.");
	for (const arquivo of arquivos)
		if (!ARQUIVO_DE_MIDIA.test(arquivo.nome))
			problemas.push(`${arquivo.nome} não é png nem gif no formato <nome>-<largura>.<ext>.`);
	const total = arquivos.reduce((soma, arquivo) => soma + arquivo.bytes, 0);
	if (total > BYTES_MAXIMOS_PASTA)
		problemas.push(
			`A pasta tem ${(total / (1024 * 1024)).toFixed(1)} MB (limite de 40 MB): publique menos telas.`,
		);
	return problemas;
}

/**
 * Markdown to paste in a PR or a fluxo page: a table of screenshots (1280 px and 390 px side by
 * side) followed by the GIFs.
 *
 * @param entrada - Repository, destination folder and published file names.
 *
 * @returns The Markdown block.
 */
export function blocoMarkdown(entrada: EntradaDoBloco): string {
	const imagem = (texto: string, nome: string): string =>
		`![${texto}](${urlDaMidia(entrada.repositorio, `${entrada.destino}/${nome}`)})`;
	const telas = new Map<string, Map<string, string>>();
	const gifs: string[] = [];
	for (const nome of [...entrada.arquivos].sort()) {
		const partes = ARQUIVO_DE_MIDIA.exec(nome)?.groups;
		const base = partes?.base;
		const largura = partes?.largura;
		if (base === undefined || largura === undefined) continue;
		if (partes?.extensao === "gif") {
			if (largura === "1280" || !entrada.arquivos.includes(`${base}-1280.gif`))
				gifs.push(imagem(base, nome));
			continue;
		}
		const larguras = telas.get(base) ?? new Map<string, string>();
		larguras.set(largura, nome);
		telas.set(base, larguras);
	}
	const linhas: string[] = [];
	if (telas.size > 0) {
		linhas.push("| Tela | 1280 px | 390 px |", "| --- | --- | --- |");
		for (const [base, larguras] of [...telas].sort(([primeira], [segunda]) =>
			primeira.localeCompare(segunda),
		)) {
			const celula = (largura: string): string => {
				const nome = larguras.get(largura);
				return nome === undefined ? "" : imagem(`${base} ${largura}`, nome);
			};
			linhas.push(`| ${base} | ${celula("1280")} | ${celula("390")} |`);
		}
		linhas.push("");
	}
	linhas.push(...gifs, "");
	return linhas.join("\n");
}
