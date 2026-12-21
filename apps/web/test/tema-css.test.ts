import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

import { test } from "vitest";

/** CSS of the panel and the sign-in pages; the public site (`site/vitrine.css`) keeps its own colours. */
const CSS_DO_PAINEL = ["../app/globals.css", "../app/components/AutenticacaoLayout.module.css"];
const TEMA = "../app/tema.css";

const ler = (caminho: string) =>
	readFileSync(new URL(caminho, import.meta.url), "utf8").replaceAll(/\/\*[\s\S]*?\*\//g, "");

/** Components of the panel and the sign-in pages (everything under `app/` but the public site). */
const COMPONENTES = readdirSync(new URL("../app/", import.meta.url), { recursive: true })
	.map(String)
	.filter((caminho) => caminho.endsWith(".tsx") && !caminho.startsWith("site"))
	.map((caminho) => `../app/${caminho}`);

const COR_SOLTA =
	/#[\da-f]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(|(?<![\w-])(?:white|black)(?![\w-])/gi;

test("o CSS do painel só usa cores do tema, nunca cores soltas", () => {
	for (const caminho of CSS_DO_PAINEL) {
		const soltas = ler(caminho).match(COR_SOLTA) ?? [];
		assert.deepEqual(soltas, [], `${caminho}: crie a cor em app/tema.css`);
	}
});

test("os componentes do painel usam as cores do tema, não as cores do Tailwind", () => {
	const paleta =
		/(?<![\w-])(?:[a-z-]+:)*(?:bg|text|border|ring|fill|stroke|divide|outline|placeholder)-(?:white|black|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(?:-\d{2,3})?\b/g;
	for (const caminho of COMPONENTES) {
		const classes = ler(caminho).match(paleta) ?? [];
		assert.deepEqual(
			classes,
			[],
			`${caminho}: use bg-(--fundo-…), text-(--texto-…) ou border-(--borda-…)`,
		);
	}
});

test("toda cor usada no painel existe no tema", () => {
	const definidas = new Set(
		[...ler(TEMA).matchAll(/^\s*(--(?:fundo|texto|borda|sombra)-[\da-f]+):/gm)].map(
			([, nome]) => nome,
		),
	);
	for (const caminho of [...CSS_DO_PAINEL, ...COMPONENTES]) {
		const usadas = [...ler(caminho).matchAll(/\((--(?:fundo|texto|borda|sombra)-[\da-f]+)\)/g)];
		const faltando = usadas.map(([, nome]) => nome).filter((nome) => !definidas.has(nome));
		assert.deepEqual(faltando, [], caminho);
	}
});

test("cada cor do tema tem a versão clara e a escura", () => {
	const definicoes = [...ler(TEMA).matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)];
	assert.ok(definicoes.length > 0);
	for (const [, nome, valor] of definicoes)
		assert.match(
			valor,
			/^light-dark\(#[\da-f]{6}(?:[\da-f]{2})?, #[\da-f]{6}(?:[\da-f]{2})?\)$/,
			nome,
		);
});

test("o atributo data-tema decide o esquema de cores da página", () => {
	const tema = ler(TEMA);
	assert.match(tema, /:root:has\(\[data-tema="escuro"\]\)\s*\{\s*color-scheme: dark;/);
	assert.match(tema, /:root:has\(\[data-tema="sistema"\]\)\s*\{\s*color-scheme: light dark;/);
});
