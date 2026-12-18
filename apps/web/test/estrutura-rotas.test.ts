import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";

import { test } from "vitest";

import { problemasDeEstrutura } from "../lib/estrutura-rotas";

test("páginas do painel dentro de (painel) e rotas públicas fora não têm problemas", () => {
	assert.deepEqual(
		problemasDeEstrutura([
			"layout.tsx",
			"error.tsx",
			"not-found.tsx",
			"globals.css",
			"components/MenuPainel.tsx",
			"(painel)/layout.tsx",
			"(painel)/loading.tsx",
			"(painel)/page.tsx",
			"(painel)/contatos/[id]/page.tsx",
			"login/page.tsx",
			"site/layout.tsx",
			"site/imovel/[id]/page.tsx",
			"cadastro/publico/[token]/page.tsx",
			"api/[...path]/route.ts",
			"contratos/[id]/visualizar/page.tsx",
		]),
		[],
	);
});

test("uma página do painel fora de (painel) perde o menu persistente", () => {
	assert.deepEqual(problemasDeEstrutura(["page.tsx", "contatos/novo/page.tsx"]), [
		"page.tsx: página fora de app/(painel)/; o menu lateral só persiste dentro do grupo.",
		"contatos/novo/page.tsx: página fora de app/(painel)/; o menu lateral só persiste dentro do grupo.",
	]);
});

test("um carregamento na raiz de app/ cobre o menu e a página inteira", () => {
	assert.deepEqual(problemasDeEstrutura(["loading.tsx"]), [
		"loading.tsx: carregamento na raiz substitui o menu lateral; use app/(painel)/loading.tsx.",
	]);
});

test("o app/ deste repositório segue a estrutura", () => {
	const raiz = path.resolve(import.meta.dirname, "../app");
	const arquivos = readdirSync(raiz, { recursive: true, encoding: "utf8" }).map((arquivo) =>
		arquivo.split(path.sep).join("/"),
	);
	assert.deepEqual(problemasDeEstrutura(arquivos), []);
});
