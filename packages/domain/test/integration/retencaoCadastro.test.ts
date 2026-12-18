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
	expect(excluidos.reduce((soma, parcela) => soma + parcela, 0)).toBe(2);
	expect(await excluirVencidos()).toBe(0);

	const apagado = { documento: false, objeto: false, arquivo: false };
	const intacto = { documento: true, objeto: true, arquivo: true };
	expect(await existe(rejeitadoVencido)).toEqual(apagado);
	expect(await existe(rascunhoVencido)).toEqual(apagado);
	for (const envio of [
		rejeitadoRecente,
		rascunhoRecente,
		rascunhoComLinkValido,
		pendente,
		aprovado,
	])
		expect(await existe(envio)).toEqual(intacto);
});
