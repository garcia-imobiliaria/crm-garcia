import JSZip from "jszip";
import { Pool } from "pg";
import { expect, test } from "vitest";

import { criarBanco } from "@crm/database";
import { presente } from "@crm/testing";

import {
	capturarAdministracao,
	wordAdministracao,
} from "../../src/contratos/administracaoContrato";
import { locacao, pessoa } from "../apoio/contratos";

import type { AdministrationData } from "@crm/shared";

const banco = {
	banco: "Banco de teste",
	agencia: "0001",
	conta: "1000-1",
	tipo: "corrente",
	titular: "Pessoa A",
	documento: "99122233344",
};
const exemplo = (): AdministrationData => ({
	...locacao("caucao"),
	locadores: [{ pessoa: pessoa("Pessoa A", "99122233344"), banco }],
});
test("administração preserva cláusulas e estilos e substitui dados e assinaturas", async () => {
	const dados = exemplo();
	presente(dados.locadores[0], "locador").pessoa.conjuge = pessoa("Pessoa Casada", "99522233344");
	dados.locadores.push({
		pessoa: pessoa("Pessoa D", "99622233344"),
		banco: { ...banco, titular: "Pessoa D" },
	});
	const zip = await JSZip.loadAsync(await wordAdministracao(dados));
	const xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
	expect(xml).toContain("Pessoa A");
	expect(xml).toContain("Pessoa Casada");
	expect(xml).toContain("Pessoa D");
	expect(xml).toContain("1.000,00");
	expect(xml).toContain("mil reais");
	expect(xml).toContain("50%");
	expect(xml).toContain("10%");
	expect(xml).not.toContain("nome completo");
	expect(xml).not.toContain("xx por extenso");
	expect(xml).toContain("Banco de teste");
});
test("administração não permite gerar um documento sem dados de repasse", async () => {
	const dados = exemplo();
	presente(dados.locadores[0], "locador").banco = {};
	await expect(wordAdministracao(dados)).rejects.toThrow(/repasse/);
});
test("snapshot fica desativado para venda, temporada e locação sem administração", async () => {
	// Pool sem servidor: qualquer consulta falharia ao conectar.
	const pool = new Pool({ host: "127.0.0.1", port: 1, connectionTimeoutMillis: 100 });
	try {
		const banco = criarBanco(pool);
		expect(
			await capturarAdministracao(banco, { ...locacao(), com_administracao: false }),
		).toBeNull();
		expect(pool.totalCount).toBe(0);
	} finally {
		await pool.end();
	}
});
