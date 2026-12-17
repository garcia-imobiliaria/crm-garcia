// Bancos descartáveis parados numa migração antiga, para testar a migração seguinte com dados
// no formato anterior.
import { randomBytes } from "node:crypto";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { Pool } from "pg";

import { migrar, opcoesPool, PASTA_MIGRACOES } from "@crm/database";

/** Bancos parados numa migração: criar, terminar as migrações e apagar tudo no fim. */
export interface BancosAntigos {
	/** Banco novo com as migrações até a dada; o pool tem uma conexão. */
	criar: () => Promise<Pool>;

	/** Apaga os bancos criados e a pasta de migrações truncada. */
	apagar: () => Promise<void>;
}

/**
 * Prepara bancos com as migrações até `ultima` (índice do journal do Drizzle).
 *
 * @param ultima - Índice da última migração aplicada.
 *
 * @returns Como criar e apagar os bancos.
 */
export async function bancosAte(ultima: number): Promise<BancosAntigos> {
	const servidor = new Pool({ ...opcoesPool(process.env), max: 1 });
	const pasta = await mkdtemp(path.join(os.tmpdir(), "crm-migracoes-"));
	await cp(PASTA_MIGRACOES, pasta, { recursive: true });
	const arquivoJournal = path.join(pasta, "meta", "_journal.json");
	const journal = JSON.parse(await readFile(arquivoJournal, "utf8")) as {
		entries: { idx: number }[];
	};
	journal.entries = journal.entries.filter((entrada) => entrada.idx <= ultima);
	await writeFile(arquivoJournal, JSON.stringify(journal));
	const nomes: string[] = [];
	return {
		async criar() {
			const nome = `crm_teste_${randomBytes(8).toString("hex")}`;
			await servidor.query(`CREATE DATABASE ${nome}`);
			nomes.push(nome);
			const pool = new Pool({ ...opcoesPool(process.env, nome), max: 1 });
			// O `DROP DATABASE ... WITH (FORCE)` da limpeza derruba a conexão ociosa: registrar, em
			// vez de deixar um erro não tratado que reprova a execução.
			pool.on("error", (erro) => {
				console.error("Conexão ociosa de teste caiu:", erro.message);
			});
			await migrar(pool, pasta);
			return pool;
		},
		async apagar() {
			for (const nome of nomes)
				await servidor.query(`DROP DATABASE IF EXISTS ${nome} WITH (FORCE)`);
			await servidor.end();
			await rm(pasta, { recursive: true, force: true });
		},
	};
}

/**
 * Mensagem do erro que o banco levantou: o Drizzle embrulha o erro do `pg` em `cause`, com o
 * texto da consulta na mensagem de fora.
 *
 * @param erro - Erro recebido.
 *
 * @returns A mensagem mais interna.
 */
export function mensagemDoBanco(erro: unknown): string {
	let atual = erro;
	while (atual instanceof Error && atual.cause instanceof Error) atual = atual.cause;
	return atual instanceof Error ? atual.message : String(atual);
}
