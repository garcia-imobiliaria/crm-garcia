// Importação do Imobzi para a nuvem (F-17), rodada só pelo workflow `import-imobzi.yml`. Os dados
// reais ficam na memória deste processo: cada registro é anonimizado antes de ir ao banco, e a
// transação só é confirmada se nenhum identificador real aparecer no destino. O log mostra
// contagens, nunca dados.
import pool from "@crm/domain/src/comum/pool";

import { executarScript } from "../executar";

import {
	anonimizarContato,
	anonimizarImovel,
	identificadoresReais,
	sobreviventes,
} from "./anonimizar";
import { buscarImoveis, gravarImovel, mapearImovel } from "./importar-imoveis";
import { buscarProprietarios, gravarContato, vincularImovel } from "./importar-proprietarios";

import type { PoolClient } from "pg";

import type { ImovelImobzi } from "./importar-imoveis";
import type { ContatoImobzi } from "./importar-proprietarios";

/** Respostas do Imobzi, só em memória. */
export interface FonteImobzi {
	imoveis: ImovelImobzi[];
	contatos: ContatoImobzi[];
}

/** Contagens da importação, seguras para o log. */
export interface ResumoImportacao {
	imoveis: number;
	contatos: number;
	vinculos: number;
	falhas: number;
}

/**
 * Executa uma gravação num ponto de salvamento: se o banco recusa o registro, só ele é desfeito.
 *
 * @param conexao - Transação em curso.
 * @param gravar - Gravação do registro.
 *
 * @returns O resultado, ou nulo quando o registro foi recusado.
 */
async function isolar<Resultado>(
	conexao: PoolClient,
	gravar: () => Promise<Resultado>,
): Promise<Resultado | null> {
	await conexao.query("SAVEPOINT registro");
	try {
		const resultado = await gravar();
		await conexao.query("RELEASE SAVEPOINT registro");
		return resultado;
	} catch {
		await conexao.query("ROLLBACK TO SAVEPOINT registro");
		return null;
	}
}

/**
 * Recusa um banco em que já existam contatos importados sem anonimização: eles seriam sobrescritos.
 *
 * @param conexao - Transação em curso.
 *
 * @throws {Error} Quando há contato do Imobzi com e-mail que não é fictício.
 */
async function recusarDadosReais(conexao: PoolClient): Promise<void> {
	const { rowCount } = await conexao.query(
		"SELECT 1 FROM contatos WHERE imobzi_id IS NOT NULL AND email NOT LIKE '%@example.com' LIMIT 1",
	);
	if (rowCount)
		throw new Error("Recusado: o destino tem dados reais do Imobzi, que seriam sobrescritos.");
}

/**
 * Linhas em que um dado pessoal da fonte poderia aparecer.
 *
 * @param conexao - Transação em curso.
 *
 * @returns Imóveis e contatos inteiros, como JSON.
 */
async function linhasDoDestino(conexao: PoolClient): Promise<unknown[]> {
	const { rows } = await conexao.query<{ registro: unknown }>(
		"SELECT to_jsonb(imoveis) AS registro FROM imoveis UNION ALL SELECT to_jsonb(contatos) FROM contatos",
	);
	return rows.map((linha) => linha.registro);
}

/**
 * Anonimiza e grava tudo numa transação, confirmada só se nenhum identificador real sobreviver.
 *
 * @param conexao - Conexão dedicada, sem transação aberta.
 * @param fonte - Respostas do Imobzi.
 *
 * @returns As contagens do que foi gravado.
 *
 * @throws {Error} Quando a fonte vem vazia, o destino tem dados reais ou um identificador sobrevive.
 */
export async function gravarAnonimizado(
	conexao: PoolClient,
	fonte: FonteImobzi,
): Promise<ResumoImportacao> {
	if (fonte.imoveis.length === 0) throw new Error("O Imobzi não devolveu nenhum imóvel.");
	const resumo: ResumoImportacao = { imoveis: 0, contatos: 0, vinculos: 0, falhas: 0 };
	await conexao.query("BEGIN");
	try {
		await recusarDadosReais(conexao);
		const nomes = fonte.contatos.flatMap((contato) =>
			[contato.fullname, contato.name].filter((nome) => typeof nome === "string"),
		);
		for (const detalhe of fonte.imoveis) {
			const id = await isolar(conexao, () =>
				gravarImovel(conexao, anonimizarImovel(mapearImovel(detalhe), nomes), {
					features: detalhe.features,
					photos: detalhe.photos,
					cover_photo: detalhe.cover_photo,
				}),
			);
			if (id === null) resumo.falhas++;
			else resumo.imoveis++;
		}
		for (const detalhe of fonte.contatos) {
			const anonimo = anonimizarContato(detalhe);
			const vinculos = await isolar(conexao, async () => {
				const id = await gravarContato(conexao, anonimo);
				let criados = 0;
				for (const imovel of anonimo.properties ?? [])
					if (await vincularImovel(conexao, id, imovel.db_id)) criados++;
				return criados;
			});
			if (vinculos === null) resumo.falhas++;
			else {
				resumo.contatos++;
				resumo.vinculos += vinculos;
			}
		}
		const reais = identificadoresReais([...fonte.imoveis, ...fonte.contatos]);
		const restantes = sobreviventes(reais, await linhasDoDestino(conexao));
		if (restantes > 0)
			throw new Error(`Nada foi gravado: ${restantes} identificador real sobreviveu no destino.`);
		await conexao.query("COMMIT");
		return resumo;
	} catch (erro) {
		await conexao.query("ROLLBACK");
		throw erro;
	}
}

/** Busca tudo no Imobzi e grava anonimizado no banco de `DATABASE_URL`. */
async function importar() {
	if (!process.env.IMOBZI_SECRET_KEY) throw new Error("Defina IMOBZI_SECRET_KEY.");
	const imoveis = await buscarImoveis();
	const proprietarios = await buscarProprietarios();
	console.log(
		`Buscados: ${imoveis.encontrados.length} imóveis e ${proprietarios.encontrados.length} proprietários; ${imoveis.falhas + proprietarios.falhas} falhas de busca.`,
	);
	const conexao = await pool.connect();
	try {
		const resumo = await gravarAnonimizado(conexao, {
			imoveis: imoveis.encontrados,
			contatos: proprietarios.encontrados,
		});
		console.log(
			`Gravados: ${resumo.imoveis} imóveis, ${resumo.contatos} contatos e ${resumo.vinculos} vínculos; ${resumo.falhas} registros recusados pelo banco.`,
		);
	} finally {
		conexao.release();
	}
}

if (import.meta.main) await executarScript(importar);
