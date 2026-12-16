// Preparo da cópia do Hermano para a produção (M1-07): o manifesto das fotos e o tipo dos arquivos
// baixados, e o prefixo das chaves igual ao da produção.
import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { png } from "@crm/testing";

import { lerManifesto, PREFIXO_PRODUCAO, tipoDoArquivo } from "../scripts/copia-local/producao";

const CABECALHO = "﻿foto_id,imovel_id,ordem,capa,arquivo";
const FOTO = "ef166a6a-c30d-42df-ae73-b591eb5e03b2";
const IMOVEL = "00041ff6-fec6-4eee-a5a8-871e4f9cedc8";

describe("lerManifesto", () => {
	test("lê as linhas entre aspas, com BOM e fim de linha do Windows", () => {
		const csv = `${CABECALHO}\r\n"${FOTO}","${IMOVEL}","1","true","${FOTO}.img"\r\n`;
		expect(lerManifesto(csv)).toEqual([{ foto: FOTO, arquivo: `${FOTO}.img` }]);
	});

	test("recusa outro cabeçalho", () => {
		expect(() => lerManifesto("foto,arquivo\n")).toThrow("Cabeçalho do manifesto inesperado");
	});

	test.each([
		["um arquivo fora da pasta", `"${FOTO}","${IMOVEL}","1","true","../senhas.txt"`],
		["uma foto sem id", `"","${IMOVEL}","1","true","${FOTO}.img"`],
		["colunas faltando", `"${FOTO}","${FOTO}.img"`],
	])("recusa %s, dizendo a linha", (_caso, linha) => {
		expect(() => lerManifesto(`${CABECALHO}\n${linha}\n`)).toThrow("Linha 2 do manifesto");
	});
});

describe("tipoDoArquivo", () => {
	test("reconhece a imagem pelo conteúdo, sem extensão", async () => {
		const jpeg = await new Bun.Image(png()).jpeg().bytes();
		expect(tipoDoArquivo(jpeg)).toBe("image/jpeg");
		expect(tipoDoArquivo(png())).toBe("image/png");
	});

	test("conteúdo que não é imagem não tem tipo", () => {
		expect(tipoDoArquivo(new TextEncoder().encode("<html>erro</html>"))).toBeNull();
	});
});

test("as chaves usam o prefixo do armazenamento da produção", () => {
	const compose = readFileSync(new URL("../../../deploy/compose.yml", import.meta.url), "utf8");
	expect(compose).toContain(`ARMAZENAMENTO_PREFIXO: ${PREFIXO_PRODUCAO}\n`);
});
