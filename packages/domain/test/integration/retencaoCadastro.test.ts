// Retenção dos documentos da ficha cadastral: envios rejeitados e rascunhos nunca enviados cujo
// link acabou perdem os arquivos 30 dias depois; o que está em análise ou aprovado não é tocado.
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";

import { buildDocumentPdf } from "@crm/testing";

import * as armazenamento from "../../src/armazenamento/servico";
import { excluirVencidos } from "../../src/cadastro/retencao";
import pool from "../../src/comum/pool";
import { usarBancoDescartavel } from "../apoio/banco";

usarBancoDescartavel();

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "crm-retencao-cadastro-"));
let usuarioId = "";

beforeAll(async () => {
	const {
		rows: [usuario],
	} = await pool.query<{ id: string }>(
		"INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES ('Teste', 'retencao-cadastro@teste.example', 'x', 'corretor') RETURNING id",
	);
	usuarioId = usuario?.id ?? "";
});

beforeEach(() => {
	process.env.UPLOAD_DIR = pasta;
	process.env.ARMAZENAMENTO_PREFIXO = "local";
});

afterAll(() => {
	fs.rmSync(pasta, { recursive: true, force: true });
});

/** Um envio com um documento, e onde o arquivo ficou. */
interface EnvioDeTeste {
	documentoId: string;
	objetoId: string;
}

/**
 * Cria um link, um envio no estado dado e um documento guardado de verdade.
 *
 * @param estado - Estado do envio, a data da revisão e a validade do link, em dias de idade.
 * @param estado.status - Estado do envio.
 * @param estado.revisadoHa - Há quantos dias foi revisado (envios rejeitados).
 * @param estado.linkExpirouHa - Há quantos dias o link expirou (negativo: ainda vale).
 *
 * @returns O documento e o objeto.
 */
async function criarEnvio(estado: {
	status: string;
	revisadoHa?: number;
	linkExpirouHa: number;
}): Promise<EnvioDeTeste> {
	const {
		rows: [link],
	} = await pool.query<{ id: string }>(
		`INSERT INTO cadastro_links (token_hash, papel, modalidade, criado_por, expira_em)
		 VALUES ($1, 'locatario', 'caucao', $2, now() - make_interval(days => $3::int)) RETURNING id`,
		[randomUUID().replaceAll("-", "").padEnd(64, "0"), usuarioId, estado.linkExpirouHa],
	);
	const {
		rows: [envio],
	} = await pool.query<{ id: string }>(
		`INSERT INTO cadastro_envios (link_id, status, enviado_em, revisado_em)
		 VALUES ($1, $2, CASE WHEN $2 = 'rascunho' THEN NULL ELSE now() END,
		   CASE WHEN $3::int IS NULL THEN NULL ELSE now() - make_interval(days => $3::int) END)
		 RETURNING id`,
		[link?.id, estado.status, estado.revisadoHa ?? null],
	);
	const objetoId = await armazenamento.guardar(buildDocumentPdf(), "application/pdf");
	const {
		rows: [documento],
	} = await pool.query<{ id: string }>(
		`INSERT INTO cadastro_documentos (envio_id, pessoa, tipo, nome, mime, objeto_id)
		 VALUES ($1, 'principal', 'identidade', 'rg.pdf', 'application/pdf', $2) RETURNING id`,
		[envio?.id, objetoId],
	);
	return { documentoId: documento?.id ?? "", objetoId };
}

/**
 * Se o documento e o arquivo ainda existem.
 *
 * @param envio - O envio de teste.
 *
 * @returns Linha do documento, linha do objeto e arquivo em disco.
 */
async function existe(envio: EnvioDeTeste) {
	const documento = await pool.query("SELECT 1 FROM cadastro_documentos WHERE id = $1", [
		envio.documentoId,
	]);
	const objeto = await pool.query<{ chave: string }>("SELECT chave FROM objetos WHERE id = $1", [
		envio.objetoId,
	]);
	const chave = objeto.rows[0]?.chave;
	return {
		documento: documento.rowCount === 1,
		objeto: objeto.rowCount === 1,
		arquivo: chave ? fs.existsSync(path.join(pasta, ...chave.split("/"))) : false,
	};
}

test("exclui rejeitados e rascunhos de link acabado após 30 dias, e só eles, sem repetir", async () => {
	const rejeitadoVencido = await criarEnvio({
		status: "rejeitado",
		revisadoHa: 31,
		linkExpirouHa: 40,
	});
	const rejeitadoRecente = await criarEnvio({
		status: "rejeitado",
		revisadoHa: 29,
		linkExpirouHa: 40,
	});
	const rascunhoVencido = await criarEnvio({ status: "rascunho", linkExpirouHa: 31 });
	const rascunhoRecente = await criarEnvio({ status: "rascunho", linkExpirouHa: 29 });
	const rascunhoComLinkValido = await criarEnvio({ status: "rascunho", linkExpirouHa: -3 });
	const pendente = await criarEnvio({ status: "pendente", linkExpirouHa: 90 });
	const aprovado = await criarEnvio({ status: "aprovado", revisadoHa: 90, linkExpirouHa: 90 });

	const excluidos = await Promise.all([excluirVencidos(), excluirVencidos()]);
	// Duas execuções ao mesmo tempo excluem cada documento uma única vez.
	// Um aprovado vencido também perde o que sobrou (os documentos dele já foram para o contato).
	expect(excluidos.reduce((soma, parcela) => soma + parcela, 0)).toBe(3);
	expect(await excluirVencidos()).toBe(0);

	const apagado = { documento: false, objeto: false, arquivo: false };
	const intacto = { documento: true, objeto: true, arquivo: true };
	expect(await existe(rejeitadoVencido)).toEqual(apagado);
	expect(await existe(rascunhoVencido)).toEqual(apagado);
	expect(await existe(aprovado)).toEqual(apagado);
	for (const envio of [rejeitadoRecente, rascunhoRecente, rascunhoComLinkValido, pendente])
		expect(await existe(envio)).toEqual(intacto);
});

/**
 * Cria um envio com dados pessoais e um revisor, sem documentos.
 *
 * @param estado - Estado, idade da revisão e fim do link, em dias.
 * @param estado.status - Estado do envio.
 * @param estado.revisadoHa - Há quantos dias foi revisado.
 * @param estado.linkExpirouHa - Há quantos dias o link expirou (negativo: ainda vale).
 * @param estado.revogadoHa - Há quantos dias o link foi revogado.
 *
 * @returns O id do envio.
 */
async function criarEnvioComDados(estado: {
	status: string;
	revisadoHa?: number;
	linkExpirouHa: number;
	revogadoHa?: number;
}): Promise<string> {
	const {
		rows: [link],
	} = await pool.query<{ id: string }>(
		`INSERT INTO cadastro_links (token_hash, papel, modalidade, criado_por, expira_em, revogado_em)
		 VALUES ($1, 'locatario', 'caucao', $2, now() - make_interval(days => $3::int),
		   CASE WHEN $4::int IS NULL THEN NULL ELSE now() - make_interval(days => $4::int) END) RETURNING id`,
		[
			randomUUID().replaceAll("-", "").padEnd(64, "1"),
			usuarioId,
			estado.linkExpirouHa,
			estado.revogadoHa ?? null,
		],
	);
	const {
		rows: [envio],
	} = await pool.query<{ id: string }>(
		`INSERT INTO cadastro_envios (link_id, status, dados, termo_versao, enviado_em, revisado_por, revisado_em)
		 VALUES ($1, $2, '{"nome":"Maria Real","cpf":"52998224725","conjuge":{"nome":"Pedro Real"}}',
		   CASE WHEN $2 = 'rascunho' THEN NULL ELSE '1' END,
		   CASE WHEN $2 = 'rascunho' THEN NULL ELSE now() - interval '100 days' END,
		   CASE WHEN $3::int IS NULL THEN NULL ELSE $4::uuid END,
		   CASE WHEN $3::int IS NULL THEN NULL ELSE now() - make_interval(days => $3::int) END)
		 RETURNING id`,
		[link?.id, estado.status, estado.revisadoHa ?? null, usuarioId],
	);
	return envio?.id ?? "";
}

/**
 * Situação de um envio: os dados e o que a linha mantém.
 *
 * @param envioId - Id do envio.
 *
 * @returns Dados, estado, datas e revisor.
 */
async function situacao(envioId: string) {
	const { rows } = await pool.query<{
		dados: Record<string, unknown>;
		status: string;
		revisado_por: string | null;
		tem_datas: boolean;
		termo_versao: string | null;
		tem_envio: boolean;
	}>(
		"SELECT dados, status, revisado_por, (revisado_em IS NOT NULL OR status = 'rascunho') AS tem_datas, termo_versao, enviado_em IS NOT NULL AS tem_envio FROM cadastro_envios WHERE id = $1",
		[envioId],
	);
	return rows[0];
}

test("apaga os dados pessoais 30 dias depois, e mantém estado, datas e revisor", async () => {
	const rejeitado = await criarEnvioComDados({
		status: "rejeitado",
		revisadoHa: 31,
		linkExpirouHa: 40,
	});
	const aprovado = await criarEnvioComDados({
		status: "aprovado",
		revisadoHa: 31,
		linkExpirouHa: 40,
	});
	const rascunhoExpirado = await criarEnvioComDados({ status: "rascunho", linkExpirouHa: 31 });
	const rascunhoRevogado = await criarEnvioComDados({
		status: "rascunho",
		linkExpirouHa: -5,
		revogadoHa: 31,
	});
	const rejeitadoRecente = await criarEnvioComDados({
		status: "rejeitado",
		revisadoHa: 29,
		linkExpirouHa: 40,
	});
	const aprovadoRecente = await criarEnvioComDados({
		status: "aprovado",
		revisadoHa: 29,
		linkExpirouHa: 40,
	});
	const rascunhoRecente = await criarEnvioComDados({ status: "rascunho", linkExpirouHa: 29 });
	const rascunhoValido = await criarEnvioComDados({ status: "rascunho", linkExpirouHa: -3 });
	// Pendente: nem revisado nem com o link vencido pesa; só a revisão conta.
	const pendente = await criarEnvioComDados({ status: "pendente", linkExpirouHa: 90 });

	await Promise.all([excluirVencidos(), excluirVencidos()]);

	for (const envioId of [rejeitado, aprovado, rascunhoExpirado, rascunhoRevogado]) {
		const apagado = await situacao(envioId);
		expect(apagado?.dados).toEqual({});
		expect(apagado?.tem_datas).toBe(true);
	}
	expect((await situacao(rejeitado))?.status).toBe("rejeitado");
	expect((await situacao(aprovado))?.status).toBe("aprovado");
	expect((await situacao(rejeitado))?.revisado_por).toBe(usuarioId);
	expect((await situacao(aprovado))?.revisado_por).toBe(usuarioId);
	// O aceite do termo (a versão e a data do envio) fica depois que os dados saem.
	for (const envioId of [rejeitado, aprovado])
		expect(await situacao(envioId)).toMatchObject({ termo_versao: "1", tem_envio: true });
	expect((await situacao(rascunhoExpirado))?.status).toBe("rascunho");
	for (const envioId of [
		rejeitadoRecente,
		aprovadoRecente,
		rascunhoRecente,
		rascunhoValido,
		pendente,
	])
		expect((await situacao(envioId))?.dados).toMatchObject({
			nome: "Maria Real",
			cpf: "52998224725",
		});
});
