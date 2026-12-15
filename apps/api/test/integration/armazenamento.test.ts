// Serviço de armazenamento sobre um banco e uma pasta deste arquivo: limite, exclusão por
// referência, limpeza por prefixo e idade, e a corrida entre excluir e referenciar.
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";

import { criarBancoDescartavel, opcoesPool } from "@crm/database";
import { driverDisco } from "@crm/domain/src/armazenamento/drivers";
import { REFERENCIAS } from "@crm/domain/src/armazenamento/repositorio";
import * as armazenamento from "@crm/domain/src/armazenamento/servico";
import { ErroDominio } from "@crm/domain/src/comum/erros";
import pool from "@crm/domain/src/comum/pool";
import { gravarFotoImportada } from "@crm/domain/src/contatos/documentos";
import { png } from "@crm/testing";

import type { BancoDescartavel } from "@crm/database";

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "crm-armazenamento-"));
let banco: BancoDescartavel | undefined;
let imovelId = "";
let usuarioId = "";

beforeAll(async () => {
	banco = await criarBancoDescartavel(process.env);
	Object.assign(pool.options, opcoesPool(process.env, banco.nome));
	const {
		rows: [usuario],
	} = await pool.query<{ id: string }>(
		"INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES ('Teste', 'armazenamento@teste.example', 'x', 'administrador') RETURNING id",
	);
	const {
		rows: [imovel],
	} = await pool.query<{ id: string }>(
		"INSERT INTO imoveis (titulo, tipo_imovel, finalidade, criado_por, codigo_referencia) VALUES ('Casa', 'casa', 'venda', $1, 'IMV-ARM') RETURNING id",
		[usuario?.id],
	);
	imovelId = imovel?.id ?? "";
	usuarioId = usuario?.id ?? "";
});

beforeEach(() => {
	process.env.UPLOAD_DIR = pasta;
	process.env.ARMAZENAMENTO_PREFIXO = "local";
	delete process.env.ARMAZENAMENTO_LIMITE;
});

afterAll(async () => {
	await pool.end();
	await banco?.apagar();
	fs.rmSync(pasta, { recursive: true, force: true });
});

/**
 * Linha do objeto, ou `undefined` se não existe.
 *
 * @param id - Id do objeto.
 *
 * @returns Chave, tipo, tamanho e hash.
 */
async function linha(id: string) {
	const { rows } = await pool.query<{
		chave: string;
		tipo: string;
		tamanho: string;
		hash: string;
	}>("SELECT chave, tipo, tamanho, hash FROM objetos WHERE id = $1", [id]);
	return rows[0];
}

const arquivoDe = (chave: string) => path.join(pasta, ...chave.split("/"));

/**
 * Põe o objeto numa galeria.
 *
 * @param objetoId - Id do objeto.
 */
async function referenciar(objetoId: string) {
	await pool.query("INSERT INTO imovel_fotos (imovel_id, objeto_id, ordem) VALUES ($1, $2, 0)", [
		imovelId,
		objetoId,
	]);
}

/**
 * Envelhece o objeto, como se tivesse sido gravado há duas horas.
 *
 * @param id - Id do objeto.
 */
async function envelhecer(id: string) {
	await pool.query("UPDATE objetos SET criado_em = now() - interval '2 hours' WHERE id = $1", [id]);
}

test("guarda com tamanho, tipo e hash, sob o prefixo do ambiente, e lê em fluxo", async () => {
	const bytes = png();
	const id = await armazenamento.guardar(bytes, "image/png");
	const objeto = await linha(id);
	expect(objeto).toEqual({
		chave: `local/${id}`,
		tipo: "image/png",
		tamanho: String(bytes.length),
		hash: createHash("sha256").update(bytes).digest("hex"),
	});
	expect(fs.readFileSync(arquivoDe(`local/${id}`))).toEqual(Buffer.from(bytes));
	const aberto = await armazenamento.abrir(id);
	expect(aberto?.tipo).toBe("image/png");
	expect(aberto?.tamanho).toBe(bytes.length);
	if (!aberto) return;
	expect(new Uint8Array(await new Response(aberto.corpo).arrayBuffer())).toEqual(bytes);
	expect(await armazenamento.abrir("00000000-0000-0000-0000-000000000000")).toBeUndefined();
});

test("acima do limite recusa com mensagem clara e não deixa linha nem arquivo", async () => {
	const { rows } = await pool.query<{ total: string }>(
		"SELECT COALESCE(sum(tamanho), 0)::text AS total FROM objetos",
	);
	process.env.ARMAZENAMENTO_LIMITE = String(Number(rows[0]?.total) + 10);
	const antes = fs.readdirSync(path.join(pasta, "local")).length;
	await expect(armazenamento.guardar(png(), "image/png")).rejects.toSatisfy(
		(erro) =>
			erro instanceof ErroDominio && erro.status === 507 && /espaço.*cheio/i.test(erro.message),
	);
	const { rows: depois } = await pool.query<{ total: string }>(
		"SELECT COALESCE(sum(tamanho), 0)::text AS total FROM objetos",
	);
	expect(depois[0]?.total).toBe(rows[0]?.total);
	expect(fs.readdirSync(path.join(pasta, "local"))).toHaveLength(antes);
});

test("falha ao gravar o arquivo não deixa a linha do objeto", async () => {
	const { rows: antes } = await pool.query("SELECT id FROM objetos");
	const arquivoNoCaminho = path.join(pasta, "ocupado");
	fs.writeFileSync(arquivoNoCaminho, "");
	process.env.UPLOAD_DIR = arquivoNoCaminho;
	await expect(armazenamento.guardar(png(), "image/png")).rejects.toThrow();
	const { rows: depois } = await pool.query("SELECT id FROM objetos");
	expect(depois).toEqual(antes);
});

test("soltar apaga só o que nada referencia, e o arquivo só no prefixo do ambiente", async () => {
	const usado = await armazenamento.guardar(png(), "image/png");
	const solto = await armazenamento.guardar(png(), "image/png");
	await referenciar(usado);
	process.env.ARMAZENAMENTO_PREFIXO = "staging";
	const deStaging = await armazenamento.guardar(png(), "image/png");
	process.env.ARMAZENAMENTO_PREFIXO = "local";

	await armazenamento.soltar([usado, solto, deStaging]);
	expect(await linha(usado)).toBeDefined();
	expect(fs.existsSync(arquivoDe(`local/${usado}`))).toBe(true);
	expect(await linha(solto)).toBeUndefined();
	expect(fs.existsSync(arquivoDe(`local/${solto}`))).toBe(false);
	expect(await linha(deStaging)).toBeUndefined();
	expect(fs.existsSync(arquivoDe(`staging/${deStaging}`))).toBe(true);
});

test("a limpeza apaga o que está solto há mais de uma hora e pula outros prefixos", async () => {
	const velho = await armazenamento.guardar(png(), "image/png");
	const recente = await armazenamento.guardar(png(), "image/png");
	const velhoUsado = await armazenamento.guardar(png(), "image/png");
	await referenciar(velhoUsado);
	process.env.ARMAZENAMENTO_PREFIXO = "preview/outro-branch";
	const deOutro = await armazenamento.guardar(png(), "image/png");
	process.env.ARMAZENAMENTO_PREFIXO = "local";
	for (const id of [velho, velhoUsado, deOutro]) await envelhecer(id);

	await armazenamento.limpar();
	expect(await linha(velho)).toBeUndefined();
	expect(fs.existsSync(arquivoDe(`local/${velho}`))).toBe(false);
	expect(await linha(recente)).toBeDefined();
	expect(await linha(velhoUsado)).toBeDefined();
	expect(await linha(deOutro)).toBeDefined();
	expect(fs.existsSync(arquivoDe(`preview/outro-branch/${deOutro}`))).toBe(true);
});

test("referência gravada durante a exclusão mantém o objeto e o arquivo", async () => {
	const id = await armazenamento.guardar(png(), "image/png");
	const cliente = await pool.connect();
	try {
		await cliente.query("BEGIN");
		await cliente.query(
			"INSERT INTO imovel_fotos (imovel_id, objeto_id, ordem) VALUES ($1, $2, 1)",
			[imovelId, id],
		);
		const exclusao = armazenamento.soltar([id]);
		await new Promise((resolver) => setTimeout(resolver, 300));
		await cliente.query("COMMIT");
		await exclusao;
	} finally {
		cliente.release();
	}
	expect(await linha(id)).toBeDefined();
	expect(fs.existsSync(arquivoDe(`local/${id}`))).toBe(true);
});

test("documentos, fotos de contatos e documentos de contratos também prendem o objeto", async () => {
	const {
		rows: [contato],
	} = await pool.query<{ id: string }>(
		"INSERT INTO contatos (nome, criado_por) VALUES ('Pessoa', $1) RETURNING id",
		[usuarioId],
	);
	const {
		rows: [contrato],
	} = await pool.query<{ id: string }>(
		"INSERT INTO contratos (titulo, dados, imovel_id, criado_por) VALUES ('Contrato', '{}', $1, $2) RETURNING id",
		[imovelId, usuarioId],
	);
	const referencias = [
		[
			"INSERT INTO imovel_documentos (imovel_id, tipo, nome, objeto_id, criado_por) VALUES ($1, 'outros', 'a.pdf', $2, $3)",
			imovelId,
		],
		[
			"INSERT INTO contato_documentos (contato_id, nome, tipo, mime, objeto_id, criado_por) VALUES ($1, 'a.pdf', 'outros', 'application/pdf', $2, $3)",
			contato?.id,
		],
		[
			"INSERT INTO contrato_documentos (contrato_id, versao, nome, mime, objeto_id, criado_por) VALUES ($1, 1, 'a.pdf', 'application/pdf', $2, $3)",
			contrato?.id,
		],
	] as const;
	const ids: string[] = [];
	for (const [sql, dono] of referencias) {
		const id = await armazenamento.guardar(new TextEncoder().encode("%PDF-1.4"), "application/pdf");
		await pool.query(sql, [dono, id, usuarioId]);
		ids.push(id);
	}
	const foto = await armazenamento.guardar(png(), "image/png");
	await pool.query(
		"INSERT INTO contato_fotos (contato_id, mime, objeto_id) VALUES ($1, 'image/png', $2)",
		[contato?.id, foto],
	);
	ids.push(foto);
	for (const id of ids) await envelhecer(id);
	await armazenamento.soltar(ids);
	await armazenamento.limpar();
	for (const id of ids) expect(await linha(id)).toBeDefined();
	expect(await armazenamento.lerBytes(foto)).toEqual(Buffer.from(png()));
});

test("a lista de referências cobre toda chave estrangeira para objetos", async () => {
	const { rows } = await pool.query<{ tabela: string }>(
		`SELECT conrelid::regclass::text AS tabela FROM pg_constraint
		WHERE contype = 'f' AND confrelid = 'objetos'::regclass ORDER BY 1`,
	);
	expect(rows.map((linha) => linha.tabela)).toEqual([...REFERENCIAS].sort());
});

test("foto importada do Imobzi: guarda a primeira e não deixa objeto ao repetir", async () => {
	const {
		rows: [contato],
	} = await pool.query<{ id: string }>(
		"INSERT INTO contatos (nome, criado_por) VALUES ('Importado', $1) RETURNING id",
		[usuarioId],
	);
	const contatoId = contato?.id ?? "";
	const primeira = png({ rgb: [1, 2, 3] });
	expect(await gravarFotoImportada(contatoId, { mime: "image/png", conteudo: primeira })).toBe(
		true,
	);
	const contar = async () =>
		Number((await pool.query<{ n: string }>("SELECT count(*) AS n FROM objetos")).rows[0]?.n ?? 0);
	const antes = await contar();
	expect(
		await gravarFotoImportada(contatoId, { mime: "image/png", conteudo: png({ rgb: [9, 9, 9] }) }),
	).toBe(false);
	expect(await contar()).toBe(antes);
	const {
		rows: [foto],
	} = await pool.query<{ objeto_id: string }>(
		"SELECT objeto_id FROM contato_fotos WHERE contato_id = $1",
		[contatoId],
	);
	expect(await armazenamento.lerBytes(foto?.objeto_id ?? "")).toEqual(Buffer.from(primeira));
});

test("a verificação grava, lê em fluxo e apaga um objeto de teste sob o prefixo", async () => {
	const resultado = await armazenamento.verificar();
	expect(resultado).toMatchObject({ bytes: 1024 * 1024 });
	// O arquivo de teste não fica no armazenamento.
	const pastaVerificacao = path.join(pasta, "local", "verificacao");
	expect(fs.existsSync(pastaVerificacao) ? fs.readdirSync(pastaVerificacao) : []).toEqual([]);
});

test("a verificação falha quando o armazenamento devolve outros bytes", async () => {
	const disco = driverDisco(pasta);
	const corrompido = {
		...disco,
		ler: async (chave: string) =>
			(await disco.ler(chave)) && new Blob([new Uint8Array(1024 * 1024)]).stream(),
	};
	await expect(armazenamento.verificar(corrompido)).rejects.toThrow(/outros bytes/);
});

test("a verificação falha quando o objeto continua lá depois de apagado", async () => {
	const disco = driverDisco(pasta);
	const ignoradas: string[] = [];
	const naoApaga = {
		...disco,
		apagar: async (chave: string) => {
			ignoradas.push(chave);
		},
	};
	await expect(armazenamento.verificar(naoApaga)).rejects.toThrow(/não apagou/);
	await Promise.all(ignoradas.map((chave) => disco.apagar(chave)));
});
