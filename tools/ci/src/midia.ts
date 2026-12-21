/** Folder (inside `e2e/`) where the roteiros write the PNGs and the GIFs. Never committed. */
export const PASTA_SAIDA = "midia-saida";

/** Folder (inside `e2e/`) where Playwright's raw videos wait to be converted. Never committed. */
export const PASTA_BRUTO = "midia-bruto";

/** Widest GIF; a wider viewport is scaled down to keep the file small. */
const LARGURA_MAXIMA_GIF = 960;

/** Frames per second of a GIF. */
const QUADROS_POR_SEGUNDO = 10;

/** A GIF above this many bytes is too heavy to embed in a PR. */
const BYTES_MAXIMOS_GIF = 8 * 1024 * 1024;

/** A GIF longer than this many seconds is too long to follow. */
const SEGUNDOS_MAXIMOS_GIF = 15;

/** Options shared by the two ffmpeg passes. */
export interface OpcoesFfmpeg {
	/** Raw `.webm` recorded by Playwright. */
	entrada: string;

	/** Palette image written by the first pass and read by the second. */
	paleta: string;

	/** GIF written by the second pass. */
	saida: string;

	/** GIF width in pixels; the height follows the aspect ratio. */
	largura: number;

	/** Seconds cut from the start (the blank page before the first navigation). */
	inicioSegundos: number;
}

/** A finished GIF, as far as the size and duration warnings are concerned. */
export interface GifGerado {
	/** File name, used in the warnings. */
	nome: string;

	/** Size in bytes. */
	bytes: number;

	/** Duration in seconds. */
	segundos: number;
}

/**
 * Turns free text into lowercase words joined by single dashes, without accents.
 *
 * @param texto - Step or roteiro name as written by a person.
 *
 * @returns The slug.
 *
 * @throws {Error} When nothing is left after the cleaning.
 */
export function slugDeMidia(texto: string): string {
	const slug = texto
		.normalize("NFD")
		.replaceAll(/\p{Diacritic}/gu, "")
		.toLowerCase()
		.replaceAll(/[^a-z0-9]+/g, "-")
		.replaceAll(/^-|-$/g, "");
	if (slug === "") throw new Error(`Nome vazio depois de limpar: "${texto}".`);
	return slug;
}

/**
 * Name of the GIF of a roteiro.
 *
 * @param roteiro - Roteiro name (file name without `.roteiro.ts`).
 * @param largura - Viewport width in pixels.
 *
 * @returns `<roteiro>-<largura>.gif`.
 */
export function nomeDoGif(roteiro: string, largura: number): string {
	return `${roteiro}-${String(largura)}.gif`;
}

/**
 * Name of a screenshot taken at one step of a roteiro.
 *
 * @param roteiro - Roteiro name.
 * @param passo - Free text naming the step.
 * @param largura - Viewport width in pixels.
 *
 * @returns `<roteiro>-<passo>-<largura>.png`, with the step slugged.
 */
export function nomeDoPng(roteiro: string, passo: string, largura: number): string {
	return `${roteiro}-${slugDeMidia(passo)}-${String(largura)}.png`;
}

/**
 * Name of the raw video of a roteiro.
 *
 * @param roteiro - Roteiro name.
 * @param largura - Viewport width in pixels.
 *
 * @returns `<roteiro>-<largura>.webm`.
 */
export function nomeDoVideo(roteiro: string, largura: number): string {
	return `${roteiro}-${String(largura)}.webm`;
}

/**
 * Width of the GIF made from a viewport.
 *
 * @param larguraDaTela - Viewport width in pixels.
 *
 * @returns The viewport width, capped at 960.
 */
export function larguraDoGif(larguraDaTela: number): number {
	return Math.min(larguraDaTela, LARGURA_MAXIMA_GIF);
}

/**
 * Filter that fixes the frame rate and the width before the palette is used.
 *
 * @param largura - GIF width in pixels.
 *
 * @returns The ffmpeg filter chain head.
 */
function filtroDeQuadros(largura: number): string {
	return `fps=${String(QUADROS_POR_SEGUNDO)},scale=${String(largura)}:-1:flags=lanczos`;
}

/**
 * Arguments of the first ffmpeg pass, which builds the best 256-colour palette of the video.
 *
 * @param opcoes - Files, width and trim.
 *
 * @returns Arguments after `ffmpeg`.
 */
export function argumentosPaleta(opcoes: OpcoesFfmpeg): string[] {
	return [
		"-y",
		"-ss",
		String(opcoes.inicioSegundos),
		"-i",
		opcoes.entrada,
		"-vf",
		`${filtroDeQuadros(opcoes.largura)},palettegen=stats_mode=diff`,
		opcoes.paleta,
	];
}

/**
 * Arguments of the second ffmpeg pass, which draws the GIF with the palette and loops it.
 *
 * @param opcoes - Files, width and trim.
 *
 * @returns Arguments after `ffmpeg`.
 */
export function argumentosGif(opcoes: OpcoesFfmpeg): string[] {
	return [
		"-y",
		"-ss",
		String(opcoes.inicioSegundos),
		"-i",
		opcoes.entrada,
		"-i",
		opcoes.paleta,
		"-lavfi",
		`${filtroDeQuadros(opcoes.largura)}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`,
		"-loop",
		"0",
		opcoes.saida,
	];
}

/**
 * Reads the duration `ffprobe -show_entries format=duration -of csv=p=0` prints.
 *
 * @param saida - Standard output of ffprobe.
 *
 * @returns Seconds, or 0 when the output is not a number.
 */
export function duracaoDoFfprobe(saida: string): number {
	const segundos = Number.parseFloat(saida);
	return Number.isFinite(segundos) ? segundos : 0;
}

/**
 * Warnings for a GIF that is too heavy or too long to embed in a PR.
 *
 * @param gif - The finished GIF.
 *
 * @returns One message per problem; empty when the GIF is fine.
 */
export function avisosDoGif(gif: GifGerado): string[] {
	const avisos: string[] = [];
	if (gif.bytes > BYTES_MAXIMOS_GIF) {
		const megabytes = (gif.bytes / (1024 * 1024)).toFixed(1);
		avisos.push(`${gif.nome} tem ${megabytes} MB (acima de 8 MB): encurte o roteiro.`);
	}
	if (gif.segundos > SEGUNDOS_MAXIMOS_GIF) {
		avisos.push(
			`${gif.nome} dura ${gif.segundos.toFixed(1)} s (acima de 15 s): corte passos do roteiro.`,
		);
	}
	return avisos;
}
