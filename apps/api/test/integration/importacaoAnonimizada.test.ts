// Importação anonimizada do Imobzi (F-17) num banco descartável, com uma fonte fictícia no lugar da API.
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";

import { criarBancoDescartavel, migrar, opcoesPool } from "@crm/database";
import pool from "@crm/domain/src/comum/pool";
import { presente } from "@crm/testing";

import { gravarAnonimizado } from "../../scripts/imobzi/importar-anonimizado";

import type { BancoDescartavel } from "@crm/database";

let banco: BancoDescartavel | undefined;

const fonte = {
	imoveis: [
		{
			db_id: 7001,
			code: "AP-101",
			building_name: "Edifício Mar Azul",
			description:
				"Vista para o mar. Falar com Maria Aparecida dos Reis, CPF 529.982.247-25, (83) 98888-7777",
			property_type: "casa",
			sale_value: 350_000,
			address: "Rua Treze de Maio, 452",
			neighborhood: "Manaíra",
			city: "João Pessoa",
			state: "PB",
			latitude: -7.1012345,
			longitude: -34.8412345,
			features: { Imóvel: [{ name: "Varanda de teste F-17", active: true }] },
			photos: {
				photos: [
					{ db_id: 1, url: "https://imobzi.example/fachada.jpg", position: 0 },
					{ db_id: 2, url: "https://imobzi.example/sala.jpg", position: 1 },
				],
			},
			cover_photo: { db_id: 2 },
		},
		{ db_id: 7002, code: "AP-102", property_type: "apartamento", city: "Cabedelo", state: "PB" },
	],
	contatos: [
		{
			db_id: 9001,
			fullname: "Maria Aparecida dos Reis",
			cpf: "529.982.247-25",
			cellphone: { number: "(83) 98888-7777" },
			email: "maria@provedor.com.br",
			properties: [{ db_id: 7001 }, { db_id: 9999 }],
		},
	],
};

/**
 * Importa numa conexão própria, devolvida ao pool no fim.
 *
 * @param dados - Respostas da fonte.
 *
 * @returns O resumo da importação.
 */
async function importar(dados: Parameters<typeof gravarAnonimizado>[1]) {
	const conexao = await pool.connect();
	try {
		return await gravarAnonimizado(conexao, dados);
	} finally {
		conexao.release();
	}
}

/**
 * Tudo o que está gravado em imóveis e contatos, como texto.
 *
 * @returns O JSON das linhas.
 */
async function gravado(): Promise<string> {
	const { rows } = await pool.query<{ registro: unknown }>(
		"SELECT to_jsonb(imoveis) AS registro FROM imoveis UNION ALL SELECT to_jsonb(contatos) FROM contatos UNION ALL SELECT to_jsonb(contato_chaves) FROM contato_chaves",
	);
	return JSON.stringify(rows);
}

beforeAll(async () => {
	banco = await criarBancoDescartavel(process.env);
	Object.assign(pool.options, opcoesPool(process.env, banco.nome));
	await migrar(pool);
});

beforeEach(async () => {
	const atual = await pool.query<{ banco: string }>("SELECT current_database() AS banco");
	expect(atual.rows[0]?.banco).toBe(presente(banco, "banco descartável").nome);
	await pool.query("TRUNCATE imoveis, contatos CASCADE");
});

afterAll(async () => {
	await pool.end();
	await banco?.apagar();
});

describe("gravarAnonimizado", () => {
	test("grava imóveis, características e proprietários sem nenhum dado real de pessoas", async () => {
		expect(await importar(fonte)).toEqual({ imoveis: 2, contatos: 1, vinculos: 1, falhas: 0 });
		const { rows } = await pool.query<Record<string, string>>(
			"SELECT codigo_referencia AS codigo, bairro, valor_venda AS valor, titulo, descricao, logradouro, latitude FROM imoveis WHERE imobzi_id='7001'",
		);
		expect(rows).toEqual([
			{
				codigo: "AP-101",
				bairro: "Manaíra",
				valor: "350000.00",
				titulo: "Edifício Mar Azul",
				descricao: "Vista para o mar. Falar com [nome], CPF [documento], [fone]",
				logradouro: "Rua Treze de Maio, 452",
				latitude: "-7.1012345",
			},
		]);
		const texto = await gravado();
		for (const trecho of ["Maria", "529", "98888", "provedor"])
			expect(texto, trecho).not.toContain(trecho);
		const caracteristicas = await pool.query("SELECT 1 FROM imovel_caracteristicas");
		expect(caracteristicas.rowCount).toBe(1);
		const fotos = await pool.query("SELECT url, is_capa FROM imovel_fotos ORDER BY ordem");
		expect(fotos.rows).toEqual([
			{ url: "https://imobzi.example/fachada.jpg", is_capa: false },
			{ url: "https://imobzi.example/sala.jpg", is_capa: true },
		]);
	});

	test("reimportar não duplica e mantém os mesmos dados fictícios", async () => {
		await importar(fonte);
		const nomes = () => pool.query("SELECT id, nome, telefone, email FROM contatos ORDER BY id");
		const antes = (await nomes()).rows;
		expect(antes).toHaveLength(1);
		await importar(fonte);
		expect((await nomes()).rows).toEqual(antes);
	});

	test("se um identificador real sobrevive, nada é gravado", async () => {
		// A cidade é mantida: um CPF digitado nela passaria pela anonimização.
		const vazado = {
			...fonte,
			imoveis: [{ ...presente(fonte.imoveis[1], "imóvel"), city: "CPF 529.982.247-25" }],
		};
		await expect(importar(vazado)).rejects.toThrow("1 identificador real");
		expect(await gravado()).toBe("[]");
	});

	test("um registro que o banco recusa conta como falha e não derruba os outros", async () => {
		const recusado = { ...presente(fonte.imoveis[1], "imóvel"), db_id: 7003, state: "Paraíba" };
		const resumo = await importar({ ...fonte, imoveis: [recusado, ...fonte.imoveis] });
		expect(resumo).toMatchObject({ imoveis: 2, falhas: 1 });
	});

	test("recusa um banco com contatos reais do Imobzi e não altera nada", async () => {
		await pool.query(
			"INSERT INTO contatos (imobzi_id, nome, email) VALUES ('9001', 'Pessoa Real', 'real@provedor.com.br')",
		);
		await expect(importar(fonte)).rejects.toThrow("dados reais");
		expect(await gravado()).toContain("Pessoa Real");
	});

	test("recusa uma fonte sem imóveis, que é sinal de falha na API", async () => {
		await expect(importar({ imoveis: [], contatos: [] })).rejects.toThrow("nenhum imóvel");
	});
});
