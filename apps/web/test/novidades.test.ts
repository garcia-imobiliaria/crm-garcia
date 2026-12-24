import { describe, expect, test } from "vitest";

import {
	avisoPendente,
	dataDaNovidade,
	destinoDaAncora,
	filtrarNovidades,
	lerArea,
	lerNovidades,
	lerTrechos,
	novidadesDaVersao,
	versaoInicial,
} from "../lib/novidades";

const texto = [
	"# Novidades",
	"",
	"Texto de abertura.",
	"",
	"## [Unreleased]",
	"",
	"### Painel",
	"",
	"- Ainda não lançado.",
	"",
	"## [0.3.0] - 2026-02-03",
	"",
	"### Painel",
	"",
	"- Primeira novidade.",
	"- Nas duas áreas.",
	"",
	"### Site",
	"",
	"- Só do site.",
	"- Nas duas áreas.",
	"",
	"## [0.2.1] - 2026-01-20",
	"",
	"## [0.2.0] - 2026-01-02",
	"",
	"### Painel",
	"",
	"- Antiga.",
	"",
].join("\n");

describe("lerNovidades", () => {
	test("lists the dated versions in file order, without Unreleased", () => {
		expect(lerNovidades(texto).map((novidade) => novidade.versao)).toEqual([
			"0.3.0",
			"0.2.1",
			"0.2.0",
		]);
	});

	test("reads the date and the areas of each line, listing a line of both areas once", () => {
		expect(lerNovidades(texto)[0]).toEqual({
			versao: "0.3.0",
			data: "2026-02-03",
			itens: [
				{ texto: "Primeira novidade.", areas: ["painel"] },
				{ texto: "Nas duas áreas.", areas: ["painel", "site"] },
				{ texto: "Só do site.", areas: ["site"] },
			],
		});
	});

	test("a group does not carry over to the next version, and a line without group is Painel", () => {
		const semGrupo = "## [0.2.0] - 2026-01-02\n### Site\n- A.\n## [0.1.0] - 2026-01-01\n- B.\n";
		expect(lerNovidades(semGrupo)[1]?.itens).toEqual([{ texto: "B.", areas: ["painel"] }]);
	});

	test("a version without bullets has no items", () => {
		expect(lerNovidades(texto)[1]?.itens).toEqual([]);
	});

	test("an empty file has no versions", () => {
		expect(lerNovidades("# Novidades\n")).toEqual([]);
	});
});

describe("lerTrechos", () => {
	const simples = (valor: string) => ({ tipo: "texto", texto: valor });

	test("plain text is one piece", () => {
		expect(lerTrechos("Só texto.")).toEqual([simples("Só texto.")]);
	});

	test("reads code, bold and internal links", () => {
		expect(lerTrechos("A `v1` em **Cadastro**, veja [a página](/cadastro).")).toEqual([
			simples("A "),
			{ tipo: "codigo", texto: "v1" },
			simples(" em "),
			{ tipo: "negrito", trechos: [simples("Cadastro")] },
			simples(", veja "),
			{ tipo: "link", rota: "/cadastro", trechos: [simples("a página")] },
			simples("."),
		]);
	});

	test("reads markers inside bold and link labels, but not inside code", () => {
		expect(lerTrechos("**[`a`](/b)**")).toEqual([
			{
				tipo: "negrito",
				trechos: [{ tipo: "link", rota: "/b", trechos: [{ tipo: "codigo", texto: "a" }] }],
			},
		]);
		expect(lerTrechos("`**a**`")).toEqual([{ tipo: "codigo", texto: "**a**" }]);
	});

	test.each([
		'<img src=x onerror="alert(1)">',
		"<b>negrito</b>",
		"[fora](https://exemplo.com)",
		"[fora](//exemplo.com)",
		"[fora](/\\exemplo.com)",
		"[fora](javascript:alert(1))",
		"[relativo](cadastro)",
		"**sem fim",
		"`sem fim",
		"[sem fim](/cadastro",
	])("%s stays as text", (linha) => {
		expect(lerTrechos(linha)).toEqual([simples(linha)]);
	});
});

describe("lerArea", () => {
	test.each([
		["painel", "painel"],
		["site", "site"],
		["outra", null],
		["", null],
		[undefined, null],
		[["site", "painel"], null],
	])("%j is %j", (valor, esperado) => {
		expect(lerArea(valor)).toBe(esperado);
	});
});

describe("filtrarNovidades", () => {
	const novidades = lerNovidades(texto);

	test("without an area keeps everything", () => {
		expect(filtrarNovidades(novidades, null)).toEqual(novidades);
	});

	test("keeps only the lines of the area and hides versions left empty", () => {
		const site = filtrarNovidades(novidades, "site");
		expect(site.map((novidade) => novidade.versao)).toEqual(["0.3.0"]);
		expect(site[0]?.itens.map((item) => item.texto)).toEqual(["Nas duas áreas.", "Só do site."]);
	});
});

describe("versaoInicial", () => {
	const novidades = lerNovidades(texto);

	test("is the newest visible version", () => {
		expect(versaoInicial(filtrarNovidades(novidades, null))).toBe("0.3.0");
		expect(versaoInicial(novidades.slice(2))).toBe("0.2.0");
	});

	test("is undefined when nothing is visible", () => {
		expect(versaoInicial([])).toBeUndefined();
	});
});

describe("destinoDaAncora", () => {
	const todas = ["0.3.0", "0.2.0"];

	test("opens a visible version", () => {
		expect(destinoDaAncora("#0.2.0", ["0.3.0", "0.2.0"], todas)).toBe("abrir");
	});

	test("shows everything when the filter hides the version", () => {
		expect(destinoDaAncora("#0.2.0", ["0.3.0"], todas)).toBe("mostrar-tudo");
	});

	test.each(["", "#", "#9.9.9", "#conteudo"])("ignores %j", (ancora) => {
		expect(destinoDaAncora(ancora, ["0.3.0"], todas)).toBeNull();
	});
});

describe("dataDaNovidade", () => {
	test.each([
		["2026-12-18", "18/12/2026"],
		["2026-01-02", "02/01/2026"],
	])("%s is %s", (data, esperado) => {
		expect(dataDaNovidade(data)).toBe(esperado);
	});
});

describe("novidadesDaVersao", () => {
	const novidades = lerNovidades(texto);

	test("finds the items of the version", () => {
		expect(novidadesDaVersao(novidades, "0.3.0")).toHaveLength(3);
	});

	test("is empty for a version without items or without a section", () => {
		expect(novidadesDaVersao(novidades, "0.2.1")).toEqual([]);
		expect(novidadesDaVersao(novidades, "9.9.9")).toEqual([]);
	});
});

describe("avisoPendente", () => {
	const novidades = lerNovidades(texto);

	test("shows to someone who never saw a version, when it has notes", () => {
		expect(avisoPendente(novidades, "0.3.0", null)).toBe(true);
	});

	test("shows to someone who saw an older version", () => {
		expect(avisoPendente(novidades, "0.3.0", "0.2.0")).toBe(true);
	});

	test("does not show again once the current version was seen", () => {
		expect(avisoPendente(novidades, "0.3.0", "0.3.0")).toBe(false);
	});

	test("does not show a version without notes", () => {
		expect(avisoPendente(novidades, "0.2.1", null)).toBe(false);
	});
});
