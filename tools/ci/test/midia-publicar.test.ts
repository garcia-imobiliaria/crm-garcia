import { describe, expect, test } from "vitest";

import {
	blocoMarkdown,
	destinoDaMidia,
	repositorioDoRemote,
	urlDaMidia,
	validarArquivos,
} from "../src/midia-publicar";

const MEGABYTE = 1024 * 1024;

describe("repositorioDoRemote", () => {
	test.each([
		"https://github.com/NivaldoFarias/crm-garcia.git",
		"https://github.com/NivaldoFarias/crm-garcia",
		"git@github.com:NivaldoFarias/crm-garcia.git",
		"ssh://git@github.com/NivaldoFarias/crm-garcia.git",
	])("reads owner and repository from %s", (remote) => {
		expect(repositorioDoRemote(remote)).toBe("NivaldoFarias/crm-garcia");
	});

	test("rejects a remote that is not on GitHub", () => {
		expect(() => repositorioDoRemote("https://example.com/a/b.git")).toThrow(/GitHub/);
	});
});

describe("destinoDaMidia", () => {
	test("a PR goes to pr/<number>", () => {
		expect(destinoDaMidia({ pr: "136" })).toBe("pr/136");
	});

	test("a PR step goes to a subfolder, for before and after", () => {
		expect(destinoDaMidia({ pr: "136", etapa: "antes" })).toBe("pr/136/antes");
	});

	test("a fluxo goes to fluxos/<nome>", () => {
		expect(destinoDaMidia({ fluxo: "cadastro-de-imovel" })).toBe("fluxos/cadastro-de-imovel");
	});

	test.each([
		{ pr: "abc" },
		{ pr: "0" },
		{ pr: "1.5" },
		{ fluxo: "../x" },
		{ fluxo: "Com Espaço" },
	])("rejects an unsafe destination %j", (entrada) => {
		expect(() => destinoDaMidia(entrada)).toThrow();
	});

	test("needs exactly one of pr and fluxo", () => {
		expect(() => destinoDaMidia({})).toThrow(/--pr ou --fluxo/);
		expect(() => destinoDaMidia({ pr: "1", fluxo: "a" })).toThrow(/--pr ou --fluxo/);
	});

	test("rejects an unknown step", () => {
		expect(() => destinoDaMidia({ pr: "1", etapa: "durante" })).toThrow(/antes|depois/);
	});
});

describe("urlDaMidia", () => {
	test("builds the blob URL with ?raw=true on the midia branch", () => {
		expect(urlDaMidia("NivaldoFarias/crm-garcia", "pr/136/a-1280.png")).toBe(
			"https://github.com/NivaldoFarias/crm-garcia/blob/midia/pr/136/a-1280.png?raw=true",
		);
	});
});

describe("validarArquivos", () => {
	test("accepts png and gif files under the limit", () => {
		expect(
			validarArquivos([
				{ nome: "a-1280.png", bytes: MEGABYTE },
				{ nome: "a-1280.gif", bytes: 5 * MEGABYTE },
			]),
		).toEqual([]);
	});

	test("refuses anything that is not png or gif, naming the file", () => {
		const problemas = validarArquivos([{ nome: "a-1280.webm", bytes: MEGABYTE }]);
		expect(problemas).toHaveLength(1);
		expect(problemas[0]).toContain("a-1280.webm");
	});

	test("refuses a folder over 40 MB", () => {
		const problemas = validarArquivos([
			{ nome: "a-1280.gif", bytes: 25 * MEGABYTE },
			{ nome: "b-1280.gif", bytes: 20 * MEGABYTE },
		]);
		expect(problemas.join("\n")).toContain("40 MB");
	});

	test("refuses an empty folder", () => {
		expect(validarArquivos([]).join("\n")).toContain("nenhum");
	});
});

describe("blocoMarkdown", () => {
	const repositorio = "NivaldoFarias/crm-garcia";
	const base = "https://github.com/NivaldoFarias/crm-garcia/blob/midia/pr/136";

	test("lists screenshots as a desktop | phone table, then the GIF", () => {
		const bloco = blocoMarkdown({
			repositorio,
			destino: "pr/136",
			arquivos: [
				"novidades-1280.gif",
				"novidades-menu-390.png",
				"novidades-menu-1280.png",
				"novidades-pagina-1280.png",
			],
		});
		expect(bloco).toBe(
			[
				"| Tela | 1280 px | 390 px |",
				"| --- | --- | --- |",
				`| novidades-menu | ![novidades-menu 1280](${base}/novidades-menu-1280.png?raw=true) | ![novidades-menu 390](${base}/novidades-menu-390.png?raw=true) |`,
				`| novidades-pagina | ![novidades-pagina 1280](${base}/novidades-pagina-1280.png?raw=true) |  |`,
				"",
				`![novidades](${base}/novidades-1280.gif?raw=true)`,
				"",
			].join("\n"),
		);
	});

	test("omits the table when there are only GIFs", () => {
		const bloco = blocoMarkdown({ repositorio, destino: "pr/136", arquivos: ["a-1280.gif"] });
		expect(bloco).not.toContain("| Tela");
		expect(bloco).toContain("![a](");
	});
});
