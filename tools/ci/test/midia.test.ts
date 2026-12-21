import { describe, expect, test } from "vitest";

import {
	argumentosGif,
	argumentosPaleta,
	avisosDoGif,
	duracaoDoFfprobe,
	larguraDoGif,
	nomeDoGif,
	nomeDoPng,
	nomeDoVideo,
	slugDeMidia,
} from "../src/midia";

describe("slugDeMidia", () => {
	test("lowercases, drops accents and joins words with single dashes", () => {
		expect(slugDeMidia("Aviso de Atualização -- Fechado!")).toBe("aviso-de-atualizacao-fechado");
	});

	test("rejects a name with no letters or digits", () => {
		expect(() => slugDeMidia("!!!")).toThrow(/vazio/);
	});
});

describe("output names", () => {
	test("a GIF is <roteiro>-<largura>.gif", () => {
		expect(nomeDoGif("novidades", 1280)).toBe("novidades-1280.gif");
	});

	test("a screenshot is <roteiro>-<passo>-<largura>.png, with the step slugged", () => {
		expect(nomeDoPng("novidades", "Página de Novidades", 390)).toBe(
			"novidades-pagina-de-novidades-390.png",
		);
	});

	test("the raw video is <roteiro>-<largura>.webm", () => {
		expect(nomeDoVideo("novidades", 1280)).toBe("novidades-1280.webm");
	});
});

describe("larguraDoGif", () => {
	test("caps a desktop viewport at 960 and keeps a phone viewport as is", () => {
		expect(larguraDoGif(1280)).toBe(960);
		expect(larguraDoGif(390)).toBe(390);
	});
});

describe("ffmpeg arguments", () => {
	const opcoes = { entrada: "in.webm", paleta: "pal.png", saida: "out.gif", largura: 960 };

	test("the palette pass skips the leading second and scales to the width at 10 fps", () => {
		expect(argumentosPaleta({ ...opcoes, inicioSegundos: 0.5 })).toEqual([
			"-y",
			"-ss",
			"0.5",
			"-i",
			"in.webm",
			"-vf",
			"fps=10,scale=960:-1:flags=lanczos,palettegen=stats_mode=diff",
			"pal.png",
		]);
	});

	test("the GIF pass applies the palette and loops forever", () => {
		expect(argumentosGif({ ...opcoes, inicioSegundos: 0.5 })).toEqual([
			"-y",
			"-ss",
			"0.5",
			"-i",
			"in.webm",
			"-i",
			"pal.png",
			"-lavfi",
			"fps=10,scale=960:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle",
			"-loop",
			"0",
			"out.gif",
		]);
	});
});

describe("duracaoDoFfprobe", () => {
	test("reads the seconds ffprobe prints", () => {
		expect(duracaoDoFfprobe("12.480000\n")).toBeCloseTo(12.48);
	});

	test("is 0 when ffprobe prints nothing usable", () => {
		expect(duracaoDoFfprobe("N/A\n")).toBe(0);
	});
});

describe("avisosDoGif", () => {
	const MEGABYTE = 1024 * 1024;

	test("is silent for a small, short GIF", () => {
		expect(avisosDoGif({ nome: "a.gif", bytes: 2 * MEGABYTE, segundos: 9 })).toEqual([]);
	});

	test("warns about size and duration separately", () => {
		const avisos = avisosDoGif({ nome: "a.gif", bytes: 9 * MEGABYTE, segundos: 16 });
		expect(avisos).toHaveLength(2);
		expect(avisos[0]).toContain("a.gif");
		expect(avisos[0]).toContain("8 MB");
		expect(avisos[1]).toContain("15 s");
	});
});
