import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, test } from "vitest";

// One Bun version everywhere: CI reads .bun-version; the images, the engines field and the
// README must say the same, or production runs a Bun that CI never tested.

const raiz = join(import.meta.dirname, "../../..");
const ler = (arquivo: string) => readFileSync(join(raiz, arquivo), "utf8");
const versao = ler(".bun-version").trim();

describe("versão do Bun", () => {
	test.each(["deploy/api.Dockerfile", "deploy/web.Dockerfile"])(
		"%s usa a imagem do .bun-version",
		(arquivo) => {
			const imagens = [...ler(arquivo).matchAll(/^FROM oven\/bun:(\S+?)(?:-slim)?(?:\s|$)/gm)].map(
				(linha) => linha[1],
			);
			expect(imagens.length).toBeGreaterThan(0);
			for (const imagem of imagens) expect(imagem).toBe(versao);
		},
	);

	test("engines.bun pede ao menos o .bun-version", () => {
		const { engines } = JSON.parse(ler("package.json")) as { engines: { bun: string } };
		expect(engines.bun).toBe(`>=${versao}`);
	});

	test("o README cita o .bun-version", () => {
		expect(ler("README.md")).toContain(`Bun ${versao} ou superior`);
	});
});
